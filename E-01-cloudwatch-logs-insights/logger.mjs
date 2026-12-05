/**
 * Logger JSON strutturato a zero dipendenze per Node.js 22+ (AWS Lambda / ECS Fargate).
 * Ogni voce viene emessa su una singola riga JSON per il parsing automatico in CloudWatch Log Insights.
 */

const LOG_LEVELS = {
  DEBUG: 10,
  INFO: 20,
  WARN: 30,
  ERROR: 40
};

function resolveMinLevel(levelName) {
  const normalized = String(levelName || process.env.LOG_LEVEL || 'INFO').toUpperCase();
  return LOG_LEVELS[normalized] ?? LOG_LEVELS.INFO;
}

/**
 * Serializza un oggetto Error preservando name, message, code e stack
 * (che JSON.stringify scarterebbe per default).
 */
export function serializeError(err) {
  if (!err) {
    return undefined;
  }
  if (err instanceof Error) {
    return {
      name: err.name,
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      stack: err.stack
    };
  }
  return { message: String(err) };
}

/**
 * Crea un logger strutturato con campi di contesto persistenti (es. service, requestId).
 */
export function createLogger(baseContext = {}, options = {}) {
  const minLevel = resolveMinLevel(options.level);

  function write(level, message, meta = {}) {
    if ((LOG_LEVELS[level] ?? LOG_LEVELS.INFO) < minLevel) {
      return;
    }

    const { error, ...restMeta } = meta;
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...baseContext,
      ...restMeta,
      ...(error !== undefined ? { error: serializeError(error) } : {})
    };

    const line = JSON.stringify(entry);
    if (level === 'ERROR') {
      console.error(line);
    } else if (level === 'WARN') {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  return {
    debug: (message, meta) => write('DEBUG', message, meta),
    info: (message, meta) => write('INFO', message, meta),
    warn: (message, meta) => write('WARN', message, meta),
    error: (message, meta) => write('ERROR', message, meta),
    child: (extraContext = {}) =>
      createLogger({ ...baseContext, ...extraContext }, options)
  };
}

/**
 * Wrapper per handler AWS Lambda (HTTP API / Function URL) che registra automaticamente
 * requestId, route, method, statusCode e durationMs in formato JSON.
 */
export function withRequestLogging(serviceName, handlerFn) {
  return async function wrappedHandler(event, context = {}) {
    const startMs = Date.now();
    const http = event?.requestContext?.http ?? {};
    const method = http.method || event?.httpMethod || 'UNKNOWN';
    const route = http.path || event?.rawPath || event?.path || '/';
    const requestId =
      context?.awsRequestId ||
      event?.requestContext?.requestId ||
      'local-request';

    const log = createLogger({
      service: serviceName,
      requestId,
      method,
      route
    });

    try {
      const response = await handlerFn(event, context, log);
      const statusCode = Number(response?.statusCode ?? 200);
      const durationMs = Date.now() - startMs;

      const levelMethod = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';
      log[levelMethod]('request_completed', { statusCode, durationMs });

      return response;
    } catch (error) {
      const durationMs = Date.now() - startMs;
      log.error('request_unhandled_error', {
        statusCode: 500,
        durationMs,
        error
      });
      throw error;
    }
  };
}
