/** Pantallas que piden sesión, con el nombre que lleva cada una en el menú. */
const SCREENS: Record<string, [es: string, en: string]> = {
  dashboard: ["dashboard", "dashboard"],
  preguntar: ["preguntas", "questions"],
  ubicaciones: ["ubicaciones", "locations"],
  inventario: ["inventario", "inventory"],
  transferencias: ["transferencias", "transfers"],
  recepcion: ["recepción", "reception"],
  operarios: ["operarios", "workers"],
  reportes: ["reportes", "reports"],
  usuarios: ["usuarios", "users"],
  configuracion: ["configuración", "settings"],
  bienvenida: ["tu cuenta", "your account"],
};

const screenAt = (pathname: string) => SCREENS[pathname.split("/")[1]];

export const isPrivatePath = (pathname: string) => !!screenAt(pathname);

/** "Cargando inventario" según la ruta; en las demás, solo "Cargando". */
export function loadingLabel(pathname: string, language: string) {
  const screen = screenAt(pathname);
  const english = language === "en";
  const verb = english ? "Loading" : "Cargando";
  return screen ? `${verb} ${screen[english ? 1 : 0]}` : verb;
}
