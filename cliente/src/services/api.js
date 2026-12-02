import { cerrarSesion, fetchAutenticado } from "./authService";
import { API_CONFIGURADA } from "./config";

function mensajeSinConexion() {
  return API_CONFIGURADA
    ? "No se pudo conectar con el servidor. Comprueba tu conexión a Internet e inténtalo de nuevo."
    : "Esta versión de la app no tiene configurada la dirección del servidor.";
}

export async function peticion(ruta, { metodo = "GET", cuerpo, descripcion, reintentos, timeoutMs } = {}) {
  let respuesta;
  const reintentosEfectivos = reintentos ?? (metodo === "GET" ? undefined : 0);

  try {
    respuesta = await fetchAutenticado(ruta, {
      method: metodo,
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      descripcion,
      reintentos: reintentosEfectivos,
      timeoutMs,
    });
  } catch (error) {
    throw new Error(error.esErrorDeRed ? mensajeSinConexion() : error.message);
  }

  let datos = null;

  try {
    datos = await respuesta.json();
  } catch (error) {
  }

  if (!respuesta.ok) {
    if (respuesta.status === 401) await cerrarSesion();

    let mensaje = datos?.error || "Error en el servidor";
    if (respuesta.status === 429 && datos?.reintentarEnSegundos) {
      mensaje = `Demasiados intentos. Inténtalo de nuevo en ${datos.reintentarEnSegundos} segundos.`;
    }

    const fallo = new Error(mensaje);
    fallo.estado = respuesta.status;
    fallo.reintentarEnSegundos = datos?.reintentarEnSegundos;
    throw fallo;
  }

  return datos;
}