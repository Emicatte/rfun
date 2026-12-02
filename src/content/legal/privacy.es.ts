import type { LegalDoc } from "./types";

export const PRIVACY_ES: LegalDoc = {
  title: "Aviso de privacidad",
  effective: "Vigente desde el 2 de diciembre de 2026",
  intro: [
    "Este aviso explica qué datos personales trata Rfun, para qué, quién los recibe, cuánto tiempo se conservan y cómo puedes ejercer tus derechos. Cubre el portal Rfun en www.rfun.io, los juegos publicados en él, SCRAPLINE y Rfun Studio. Es información para ti: aceptar los Términos del servicio es un paso distinto, y no pedimos tu consentimiento cuando la ley no lo exige.",
  ],
  sections: [
    {
      title: "1. Quién es el responsable",
      body: [
        "El responsable de tus datos personales es RPagos Sociedad de Responsabilidad Limitada (RPagos S.R.L.), cédula jurídica 3-102-935131, con domicilio social en Edificio Latitud Norte, 3.er piso (oficinas de Quatro Legal), 400 m norte de Construplaza, Guachipelín, San Rafael, Escazú, San José, Costa Rica.",
        "Para cualquier consulta o solicitud sobre privacidad, escribe a stefano@rpagos.com.",
      ],
    },
    {
      title: "2. El portal y sus juegos",
      body: [
        "Puedes usar el portal sin cuenta. Cuando lo visitas:",
        {
          list: [
            "nuestro proveedor de alojamiento trata los datos técnicos necesarios para entregar las páginas, como tu dirección IP, el tipo de navegador y las páginas solicitadas, y los guarda en sus registros durante un tiempo limitado;",
            "si eliges un idioma, una cookie «lang» lo recuerda durante un año;",
            "los juegos guardan puntuaciones y progreso en el almacenamiento local de tu navegador, en tu dispositivo; nosotros no los recibimos;",
            "los juegos de Game Surge Studios contactan con el servicio del estudio (Google Firebase) para comprobar si el juego está disponible y le envían el tiempo de juego con un identificador aleatorio creado para tu dispositivo. El estudio recibe y trata estos datos. El portal bloquea otras solicitudes de analítica que algunos juegos intentan hacer.",
          ],
        },
        "En el portal no usamos cookies de analítica, de publicidad ni de seguimiento.",
      ],
    },
    {
      title: "3. SCRAPLINE",
      body: [
        "SCRAPLINE funciona en su propio sitio. Para preparar una partida multijugador, los datos de conexión pasan por nuestros servidores (proveedor de alojamiento y caché). Después la partida se juega directamente entre los navegadores de los jugadores, por lo que los jugadores de una partida pueden ver la dirección de red (dirección IP) de los demás.",
      ],
    },
    {
      title: "4. Rfun Studio",
      body: [
        "Rfun Studio necesita una cuenta. Tratamos:",
        {
          list: [
            "datos de la cuenta: correo electrónico, nombre visible, contraseña (guardada solo como hash Argon2id), idioma;",
            "la aceptación de los Términos del servicio: versión, fecha y hora, y dirección IP;",
            "tu contenido: prompts, imágenes y videos subidos (que pueden mostrar a otras personas), resultados generados, colecciones y proyectos;",
            "para «Reemplazar personas»: tu confirmación de que tienes los derechos y el consentimiento de las personas que aparecen, con su versión y hora;",
            "datos de uso: historial de generaciones, modelos y ajustes usados, el costo cobrado por el proveedor, saldo y movimientos de créditos;",
            "datos de seguridad: dirección IP y navegador de cada sesión, registros de eventos de seguridad (como el registro, los cambios y restablecimientos de contraseña y la eliminación de la cuenta) y contadores de solicitudes usados para frenar abusos.",
          ],
        },
        "Rfun Studio usa solo cookies necesarias para el servicio o activadas a petición tuya: una cookie de sesión (30 días desde tu última visita, como máximo 90), un token de seguridad contra solicitudes falsificadas (30 días), una cookie de idioma y una cookie que recuerda si el panel lateral está abierto (un año cada una). No usa cookies de analítica ni de publicidad.",
        "No usamos tus fotos para reconocer o identificar a nadie y no creamos plantillas faciales. Los proveedores de IA procesan las imágenes que envías para producir el resultado que pides.",
      ],
    },
    {
      title: "5. Para qué usamos tus datos",
      body: [
        "Cuando la ley exige indicar una base jurídica (por ejemplo, el Reglamento General de Protección de Datos de la UE), nos basamos en:",
        {
          list: [
            "la ejecución de nuestro contrato contigo: para ofrecerte el portal, los juegos y Rfun Studio, ejecutar tus generaciones, mantener tu biblioteca y enviarte correos del servicio, como la confirmación del correo y el restablecimiento de la contraseña;",
            "nuestro interés legítimo: para mantener Rfun seguro, prevenir abusos y fraudes, aplicar los límites de la beta, gestionar denuncias y demostrar que se aceptaron los Términos;",
            "obligaciones legales: para responder a las autoridades y conservar los registros que exige la ley.",
          ],
        },
        "No vendemos datos personales, no los usamos para publicidad y no usamos tu contenido para entrenar modelos de IA. Nuestros controles automáticos pueden rechazar un prompt; no toman decisiones con efectos jurídicos sobre ti.",
      ],
    },
    {
      title: "6. Quién recibe tus datos",
      body: [
        "Compartimos datos personales solo con los proveedores que operan Rfun por cuenta nuestra, y solo en la medida necesaria para ello:",
        {
          list: [
            "Vercel (alojamiento del portal, de los juegos, de SCRAPLINE y de Rfun Studio; registros);",
            "Neon (base de datos de Rfun Studio), Upstash (caché y contadores de solicitudes), Cloudflare R2 (almacenamiento de imágenes y videos de Rfun Studio);",
            "Google, mediante la Gemini API, y fal.ai junto con las empresas cuyos modelos ejecuta fal.ai: reciben los prompts, imágenes y videos necesarios para cada generación que solicitas con sus modelos;",
            "nuestro proveedor de envío de correo, para enviar los correos del servicio.",
          ],
        },
        "Según sus términos, los proveedores de IA pueden conservar prompts, entradas y resultados durante un tiempo limitado: fal.ai los conserva por defecto hasta 90 días; Google los conserva para vigilar abusos y, según el nivel de servicio, puede usarlos para mejorar sus productos, en cuyo caso revisores autorizados pueden leerlos. Las imágenes usadas con modelos de fal.ai se suben al almacenamiento de fal.ai para procesarlas.",
        "Game Surge Studios recibe los datos descritos en la sección 2 para sus juegos. También podemos comunicar datos a autoridades o tribunales cuando la ley lo exige.",
      ],
    },
    {
      title: "7. Transferencias internacionales",
      body: [
        "Vercel, Google, fal.ai, Cloudflare, Neon y Upstash son empresas con sede en Estados Unidos. Nuestra aplicación y la base de datos de Rfun Studio están configuradas en la Unión Europea (Fráncfort), pero tus datos también pueden tratarse en Estados Unidos y en otros países donde operan estos proveedores, según sus términos y garantías.",
      ],
    },
    {
      title: "8. Cuánto tiempo conservamos los datos",
      body: [
        {
          list: [
            "Cuenta de Rfun Studio: hasta que la eliminas; después la cuenta se anonimiza.",
            "Prompts: hasta que eliminas tu cuenta.",
            "Imágenes y videos: hasta que los eliminas a ellos o a tu cuenta; después se borran de nuestro almacenamiento en un plazo de 8 días.",
            "Sesiones: caducan 30 días después de tu última visita y como máximo a los 90 días. La dirección IP y el navegador de una sesión se borran cuando eliminas tu cuenta y, en todo caso, 12 meses después de que termine la sesión.",
            "Registros de eventos de seguridad y de la aceptación de los Términos: se conservan mientras exista la cuenta y después de su anonimización, sin la dirección IP pasados 12 meses.",
            "Movimientos de créditos: se conservan sin tu identidad después de anonimizar la cuenta, por motivos contables.",
            "Contadores de solicitudes: caducan automáticamente en pocas horas.",
            "Registros del alojamiento y copias en poder de los proveedores de IA: durante los plazos fijados por esos proveedores, como se indica en la sección 6.",
            "Datos en tu navegador (progreso de los juegos, idioma): hasta que los borras.",
          ],
        },
      ],
    },
    {
      title: "9. Tus derechos",
      body: [
        "Según la ley que te sea aplicable, tienes derecho a acceder a tus datos, a rectificarlos o suprimirlos, a oponerte a su tratamiento o limitarlo, a recibirlos en un formato portable y a retirar el consentimiento que hayas dado.",
        "En Rfun Studio puedes ver y editar tu perfil, descargar y eliminar tu contenido y eliminar tu cuenta desde Ajustes. Para todo lo demás, escribe a stefano@rpagos.com desde el correo de tu cuenta, o indícanos cómo verificar que la solicitud es tuya. Respondemos a las solicitudes de acceso, rectificación y supresión en un plazo de 5 días hábiles cuando se aplica la ley de Costa Rica y, en todo caso, en un mes.",
        "Puedes presentar una reclamación ante una autoridad de protección de datos: en Costa Rica, la Agencia de Protección de Datos de los Habitantes (PRODHAB); en la Unión Europea, la autoridad del país donde vives (en Italia, el Garante per la protezione dei dati personali).",
      ],
    },
    {
      title: "10. Menores",
      body: [
        "Rfun es para personas de 18 años o más. No recogemos a sabiendas datos de menores. Si sabemos que una cuenta pertenece a un menor, la cerramos y eliminamos sus datos.",
      ],
    },
    {
      title: "11. Seguridad",
      body: [
        "Protegemos los datos con conexiones cifradas, contraseñas guardadas como hash, cookies de sesión seguras con protección contra solicitudes falsificadas, almacenamiento privado de imágenes y videos que se sirven mediante enlaces que caducan, límites de solicitudes y claves de los proveedores que nunca llegan a tu navegador. Ningún sistema es totalmente seguro; si una brecha te afecta, te avisaremos como exige la ley.",
      ],
    },
    {
      title: "12. Cambios en este aviso",
      body: [
        "Actualizamos este aviso cuando cambian Rfun o la ley y publicamos aquí la nueva versión con su fecha de vigencia. Si un cambio es importante, también avisamos a los usuarios de Rfun Studio por correo o en Rfun Studio.",
      ],
    },
  ],
};
