// Dynamic Expo config. Expo passes the static `app.json` contents in as `config`,
// so everything there is preserved; this file only adds what `app.json` cannot express.
//
// Android push (FCM) needs `google-services.json` at build time. On EAS the file is
// provided through the secret file environment variable `GOOGLE_SERVICES_JSON`
// (its value is the path of the file on the build worker). For local prebuilds it
// falls back to a git-ignored `./google-services.json` in this folder.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
