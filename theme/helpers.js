module.exports = {
  // Return the first argument if truthy, otherwise the fallback.
  // Usage: {{> partial param=(defaultTo someValue "default")}}
  defaultTo: (value, fallback) => value || fallback,
};
