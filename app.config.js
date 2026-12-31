// google-services.json (Firebase) bo'lsa, push yoqiladi; bo'lmasa ilova pushsiz ham yig'iladi.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  if (fs.existsSync(path.join(__dirname, 'google-services.json'))) config.android.googleServicesFile = './google-services.json';
  return config;
};
