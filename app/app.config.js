// Extends app.json. Set BASE_PATH (for example "/find-now") when hosting under a sub-path such as
// a GitHub Pages project site. Leave it unset for a custom domain or subdomain at the root.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.BASE_PATH ? { baseUrl: process.env.BASE_PATH } : {}),
  },
});
