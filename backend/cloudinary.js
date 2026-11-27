require("dotenv").config();
const cloudinary = require("cloudinary").v2

// CONFIGURACIÓN DEL AMACENAMIENTO EN LA NUBE

// usamos  .trim() para eliminar los espacios accidentales al final de cada linea en .env

const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
const apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
const apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();

cloudinary.config({
  cloud_name: cloudName,
  api_key: apiKey,
  api_secret: apiSecret
});

//Recibe una imagen en formato base64 desde el frontend y la sube a Cloudinary
// en la carpeta "mi_tienda_produsctos" y retorna un enlace seguro (https).

async function subirImganeCloudinary(imagenBase64) {
    if (!cloudName || !apiKey || !apiSecret) {
        throw new Error(
            "Falatan las credenciales de Cloudinary en el archivo .env"
        );
    }
    // Detectar si el API Secret se copio truncado "..." desde la tabla de cloudinary
    if (apiSecret.includes("...")) {
        throw new Error(
            "Tu API SECRET en .env esta incompleta"
        );
    }

    const resultado = await cloudinary.uploader.upload(imagenBase64, {
        folder: "mi_tienda_productos",
        resource_type: "image",
    });

    // Retornamos la URL pública segura (https://........)

    return resultado.secure_url;
}

module.exports = { cloudinary, SubirImagenCloudinary: subirImganeCloudinary, subirImganeCloudinary };