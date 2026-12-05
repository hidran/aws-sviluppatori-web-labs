#!/usr/bin/env bash
set -euo pipefail

# Bootstrap Amazon Linux 2023 per il lab A-02 (ALB + Target Group + IMDSv2)
# Installa Node.js 22 e avvia un server HTTP leggero sulla porta 3000 come servizio systemd.

dnf update -y -q
if ! dnf install -y nodejs22; then
  dnf install -y nodejs
fi

APP_DIR="/opt/web-api-demo"
mkdir -p "${APP_DIR}"

cat <<'EOF' > "${APP_DIR}/server.mjs"
import http from "node:http";
import os from "node:os";

const PORT = Number(process.env.PORT || 3000);
const IMDS_BASE = "http://169.254.169.254/latest";

async function fetchImdsV2Token() {
  const res = await fetch(`${IMDS_BASE}/api/token`, {
    method: "PUT",
    headers: { "X-aws-ec2-metadata-token-ttl-seconds": "21600" },
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) {
    throw new Error(`IMDSv2 token HTTP ${res.status}`);
  }
  return res.text();
}

async function fetchMetadataPath(token, path) {
  const res = await fetch(`${IMDS_BASE}/meta-data/${path}`, {
    headers: { "X-aws-ec2-metadata-token": token },
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) {
    throw new Error(`IMDSv2 metadata ${path} HTTP ${res.status}`);
  }
  return res.text();
}

async function getInstanceIdentity() {
  try {
    const token = await fetchImdsV2Token();
    const [instanceId, availabilityZone, localIpv4] = await Promise.all([
      fetchMetadataPath(token, "instance-id"),
      fetchMetadataPath(token, "placement/availability-zone"),
      fetchMetadataPath(token, "local-ipv4"),
    ]);
    return {
      source: "IMDSv2",
      instanceId,
      availabilityZone,
      localIpv4,
      hostname: os.hostname(),
    };
  } catch (err) {
    return {
      source: "fallback-local",
      instanceId: "unknown",
      availabilityZone: "unknown",
      localIpv4: "unknown",
      hostname: os.hostname(),
      metadataError: err.message,
    };
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/health") {
    return sendJson(res, 200, {
      status: "healthy",
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  }

  if (req.method === "GET" && (url.pathname === "/api/whoami" || url.pathname === "/api/info")) {
    const identity = await getInstanceIdentity();
    return sendJson(res, 200, {
      service: "aws-web-api-demo",
      path: url.pathname,
      nodeVersion: process.version,
      ...identity,
      timestamp: new Date().toISOString(),
    });
  }

  if (req.method === "GET" && url.pathname === "/") {
    const identity = await getInstanceIdentity();
    return sendJson(res, 200, {
      message: "AWS per Sviluppatori Web: server attivo dietro Application Load Balancer",
      endpoints: ["/health", "/api/whoami"],
      instanceId: identity.instanceId,
      availabilityZone: identity.availabilityZone,
    });
  }

  return sendJson(res, 404, {
    error: "Not Found",
    path: url.pathname,
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`web-api-demo in ascolto su http://0.0.0.0:${PORT} (${process.version})`);
});
EOF

NODE_BIN="$(command -v node)"

cat <<EOF > /etc/systemd/system/web-api-demo.service
[Unit]
Description=AWS per Sviluppatori Web - API Demo Node.js 22
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
ExecStart=${NODE_BIN} ${APP_DIR}/server.mjs
Restart=always
RestartSec=3
Environment=PORT=3000

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now web-api-demo.service
