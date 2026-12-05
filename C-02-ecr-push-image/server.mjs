import http from 'node:http';
import os from 'node:os';

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
const APP_ENV = process.env.APP_ENV ?? 'local';
const APP_VERSION = process.env.APP_VERSION ?? '1.0.0';
const STARTED_AT = new Date().toISOString();

const COURSES = [
  {
    id: 1,
    slug: 'docker-aws-overview',
    title: 'Container su AWS: App Runner, ECS Fargate ed EKS',
    level: 'intermedio',
    durationMinutes: 10,
  },
  {
    id: 2,
    slug: 'amazon-ecr-push',
    title: 'Repository Amazon ECR e immagini Docker multi-stage',
    level: 'intermedio',
    durationMinutes: 14,
  },
  {
    id: 3,
    slug: 'aws-app-runner',
    title: 'Deploy rapido di container con AWS App Runner',
    level: 'intermedio',
    durationMinutes: 16,
  },
  {
    id: 4,
    slug: 'amazon-ecs-fargate',
    title: 'Orchestrazione serverless con Amazon ECS e Fargate',
    level: 'avanzato',
    durationMinutes: 18,
  },
];

let isShuttingDown = false;

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const method = req.method ?? 'GET';
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const { pathname } = url;

  // Endpoint di health check usato da Docker, AWS App Runner e Application Load Balancer
  if (method === 'GET' && pathname === '/health') {
    if (isShuttingDown) {
      return sendJson(res, 503, {
        status: 'draining',
        message: 'Container in chiusura controllata',
      });
    }
    return sendJson(res, 200, {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      version: APP_VERSION,
      environment: APP_ENV,
    });
  }

  if (method === 'GET' && pathname === '/api/info') {
    return sendJson(res, 200, {
      service: 'aws-corso-container-api',
      version: APP_VERSION,
      environment: APP_ENV,
      nodeVersion: process.version,
      architecture: process.arch,
      platform: process.platform,
      hostname: os.hostname(),
      startedAt: STARTED_AT,
    });
  }

  if (method === 'GET' && pathname === '/api/courses') {
    const levelFilter = url.searchParams.get('level');
    const items = levelFilter
      ? COURSES.filter((course) => course.level === levelFilter)
      : COURSES;

    return sendJson(res, 200, {
      count: items.length,
      version: APP_VERSION,
      items,
    });
  }

  if (method === 'GET' && pathname === '/') {
    return sendJson(res, 200, {
      message: 'API Node.js 22 pronta per Amazon ECR, AWS App Runner ed ECS Fargate',
      endpoints: ['/health', '/api/info', '/api/courses'],
    });
  }

  return sendJson(res, 404, {
    error: 'Not Found',
    path: pathname,
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(
    JSON.stringify({
      level: 'info',
      event: 'server_started',
      port: PORT,
      environment: APP_ENV,
      version: APP_VERSION,
      arch: process.arch,
      nodeVersion: process.version,
    }),
  );
});

// Chiusura controllata (graceful shutdown) per rolling deploy su App Runner ed ECS Fargate
function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  console.log(
    JSON.stringify({
      level: 'info',
      event: 'shutdown_started',
      signal,
    }),
  );

  // Chiude nuove connessioni e attende il completamento delle richieste attive
  server.close((err) => {
    if (err) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'shutdown_error',
          message: err.message,
        }),
      );
      process.exit(1);
    }
    console.log(
      JSON.stringify({
        level: 'info',
        event: 'shutdown_complete',
        signal,
      }),
    );
    process.exit(0);
  });

  // Timeout di sicurezza prima che ECS/Docker invii SIGKILL (di default dopo 30s)
  setTimeout(() => {
    console.error(
      JSON.stringify({
        level: 'warn',
        event: 'shutdown_forced',
        signal,
      }),
    );
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
