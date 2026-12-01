// Logs every API request when it finishes, e.g.  POST /api/posts 201 12.3 ms
const colors = { 2: 32, 3: 36, 4: 33, 5: 31 }; // ANSI colors: green, cyan, yellow, red

module.exports = function logger(req, res, next) {
  const start = performance.now();
  res.on('finish', () => {
    const ms = (performance.now() - start).toFixed(1);
    const color = colors[String(res.statusCode)[0]] ?? 0;
    console.log(`${req.method} ${req.originalUrl} \x1b[${color}m${res.statusCode}\x1b[0m ${ms} ms`);
  });
  next();
};
