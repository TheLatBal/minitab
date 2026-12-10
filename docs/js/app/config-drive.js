// Conexión con Google Drive: rellena esto con los datos de tu proyecto de Google Cloud.
// Los pasos para conseguirlos están en el README, en la sección «Google Drive».
//
// No son secretos: el ID de cliente y la clave de API van dentro de cualquier web que
// use Google. Lo que protege los datos es que cada persona entra con su propia cuenta
// y la web solo puede abrir los archivos que esa persona elige o crea con ella.
// Si los dejas vacíos, la web funciona igual, pero sin el botón de Drive.

export const CONFIG_DRIVE = {
  clientId: "1048102039507-jvfvg28ihgacl96vk8a9gidurg4dk8ck.apps.googleusercontent.com",   // ID de cliente OAuth, termina en .apps.googleusercontent.com
  apiKey: "AIzaSyBnRmYOhLzs3mow9Lm8Avebu1WGMM3RPVA",     // Clave de API, empieza por AIza
  appId: "1048102039507",      // Número del proyecto (Project number), solo cifras
};
