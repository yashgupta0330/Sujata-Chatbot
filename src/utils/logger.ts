export const logger = {
  info: (message: string, context?: any) => {
    console.log(JSON.stringify({ level: 'INFO', message, context, timestamp: new Date().toISOString() }));
  },
  error: (message: string, error?: any) => {
    console.error(JSON.stringify({ level: 'ERROR', message, error: error?.message || error, stack: error?.stack, timestamp: new Date().toISOString() }));
  },
  warn: (message: string, context?: any) => {
    console.warn(JSON.stringify({ level: 'WARN', message, context, timestamp: new Date().toISOString() }));
  },
  debug: (message: string, context?: any) => {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(JSON.stringify({ level: 'DEBUG', message, context, timestamp: new Date().toISOString() }));
    }
  }
};
