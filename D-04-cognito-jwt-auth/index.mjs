// Lambda Node.js 22/24 ESM protetta da Amazon API Gateway HTTP API + Cognito JWT Authorizer.
// API Gateway verifica firma, issuer, audience e scadenza del token JWT PRIMA di invocare questa Lambda:
// le richieste prive di token valido ricevono 401 Unauthorized direttamente da API Gateway (costo Lambda = 0).

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
};

function response(statusCode, body) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

export const handler = async (event) => {
  const method = event.requestContext?.http?.method || "GET";
  const path = (event.rawPath || "/me").replace(/\/+$/, "") || "/";

  // Rotta pubblica opzionale (senza JWT Authorizer associato su API Gateway)
  if (method === "GET" && path === "/public") {
    return response(200, {
      status: "ok",
      public: true,
      message: "Endpoint pubblico raggiungibile senza autenticazione",
    });
  }

  // I claim verificati vengono iniettati da API Gateway HTTP API JWT Authorizer
  const claims = event.requestContext?.authorizer?.jwt?.claims;
  if (!claims || !claims.sub) {
    return response(401, {
      error: "Token JWT mancante o claim 'sub' non disponibile",
    });
  }

  const user = {
    sub: String(claims.sub),
    email: claims.email ? String(claims.email) : null,
    username: claims["cognito:username"] ? String(claims["cognito:username"]) : null,
    tokenUse: claims.token_use ? String(claims.token_use) : null,
    issuer: claims.iss ? String(claims.iss) : null,
    expiresAt: claims.exp ? new Date(Number(claims.exp) * 1000).toISOString() : null,
  };

  return response(200, {
    message: user.email
      ? `Benvenuto ${user.email}, la tua identità Cognito è stata verificata da API Gateway`
      : "Identità Cognito verificata con successo da API Gateway",
    user,
  });
};
