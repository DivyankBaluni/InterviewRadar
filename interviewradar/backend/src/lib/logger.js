const isDev = process.env.NODE_ENV !== 'production';

function log(level, data) {
  const entry = typeof data === 'string' ? { msg: data } : data;
  const line   = JSON.stringify({ ts: new Date().toISOString(), level, ...entry });
  if (level === 'error') process.stderr.write(line + '\n');
  else                   process.stdout.write(line + '\n');
}

export const logger = {
  info:  (d) => log('info',  d),
  warn:  (d) => log('warn',  d),
  error: (d) => log('error', d),
  debug: (d) => isDev && log('debug', d),
};
