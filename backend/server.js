require("dotenv").config();
const express = require("express");
const cors = require("cors");
const crypto = require("node:crypto");
const conexion = require("./db"); // Conexión MySQL creada en db.js
const Resena = require("./mongo"); // Modelo MongoDB creado en mongo.js
const { subirImagenCloudinary } = require("./cloudinary"); // Servicio de imágenes Cloudinary

const app = express();

// Middlewares globales
app.use(cors()); // Permitir peticiones desde el frontend
// Ampliamos el límite a 10MB para permitir el envío de imágenes en Base64 hacia Cloudinary
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: false }));

function autenticarAdministradorContacto(req, res, next) {
  const claveConfigurada = process.env.CONTACT_ADMIN_PASSWORD;
  if (!claveConfigurada) {
    return res.status(503).json({ mensaje: "El acceso de administrador no está configurado." });
  }

  const autorizacion = req.get("authorization") || "";
  const coincidencia = autorizacion.match(/^Basic ([A-Za-z0-9+/]+=*)$/);
  if (!coincidencia) {
    return res.status(401).json({ mensaje: "Contraseña de administrador incorrecta." });
  }

  const credenciales = Buffer.from(coincidencia[1], "base64");
  const credencialesEsperadas = Buffer.from(`admin:${claveConfigurada}`);
  if (
    credenciales.length !== credencialesEsperadas.length ||
    !crypto.timingSafeEqual(credenciales, credencialesEsperadas)
  ) {
    return res.status(401).json({ mensaje: "Contraseña de administrador incorrecta." });
  }

  next();
}

// Verificar al iniciar que la tabla 'productos' en MySQL tenga la columna 'imagen_url'
conexion.query("SHOW COLUMNS FROM productos LIKE 'imagen_url'", (err, resultados) => {
  if (!err && Array.isArray(resultados) && resultados.length === 0) {
    conexion.query("ALTER TABLE productos ADD COLUMN imagen_url VARCHAR(500) DEFAULT NULL", (errAlter) => {
      if (!errAlter) {
        console.log("Columna 'imagen_url' verificada/agregada en la tabla 'productos' (MySQL).");
      }
    });
  }
});

// Ruta de prueba
app.get("/", (req, res) => {
  res.send("Servidor funcionando correctamente");
});

// ==========================================
// RUTAS DE PRODUCTOS (MYSQL + CLOUDINARY)
// ==========================================

// 1. Obtener todos los productos (READ)
app.get("/productos", (req, res) => {
  const sql = "SELECT * FROM productos";
  conexion.query(sql, (error, resultados) => {
    if (error) {
      console.error("Error al consultar:", error);
      return res.status(500).json({ mensaje: "Error al consultar los productos" });
    }
    res.json(resultados);
  });
});

// 2. Crear un nuevo producto con imagen opcional en Cloudinary (CREATE)
app.post("/productos", async (req, res) => {
  try {
    const { nombre, precio, stock, imagenBase64, imagen_url } = req.body;
    let urlImagenFinal = imagen_url || null;

    // Si el usuario seleccionó un archivo de imagen, lo subimos primero a Cloudinary
    if (imagenBase64) {
      urlImagenFinal = await subirImagenCloudinary(imagenBase64);
    }

    const sql = "INSERT INTO productos (nombre, precio, stock, imagen_url) VALUES (?, ?, ?, ?)";
    const valores = [nombre, precio, stock, urlImagenFinal];

    conexion.query(sql, valores, (error, resultado) => {
      if (error) {
        console.error("Error al insertar:", error);
        return res.status(500).json({ mensaje: "Error al crear el producto en MySQL" });
      }

      res.status(201).json({
        mensaje: "Producto creado correctamente",
        id: resultado.insertId,
        imagen_url: urlImagenFinal,
      });
    });
  } catch (error) {
    console.error("Error al subir imagen o crear producto:", error.message);
    res.status(500).json({
      mensaje: error.message || "Error al subir la imagen a Cloudinary",
    });
  }
});

// 3. Actualizar un producto existente y cambiar su imagen si el usuario elige otra (UPDATE)
app.put("/productos/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const { nombre, precio, stock, imagenBase64, imagen_url } = req.body;
    let urlImagenFinal = imagen_url || null;

    // Si el usuario escogió una nueva imagen al editar, la subimos a Cloudinary y reemplazamos el enlace
    if (imagenBase64) {
      urlImagenFinal = await subirImagenCloudinary(imagenBase64);
    }

    const sql =
      "UPDATE productos SET nombre = ?, precio = ?, stock = ?, imagen_url = COALESCE(?, imagen_url) WHERE id = ?";
    const valores = [nombre, precio, stock, urlImagenFinal, id];

    conexion.query(sql, valores, (error, resultado) => {
      if (error) {
        console.error("Error al actualizar:", error);
        return res.status(500).json({ mensaje: "Error al actualizar el producto" });
      }
      res.json({
        mensaje: "Producto actualizado correctamente",
        imagen_url: urlImagenFinal,
      });
    });
  } catch (error) {
    console.error("Error al actualizar producto o imagen:", error.message);
    res.status(500).json({
      mensaje: error.message || "Error al actualizar la imagen en Cloudinary",
    });
  }
});

// 4. Eliminar un producto (DELETE)
app.delete("/productos/:id", (req, res) => {
  const id = req.params.id;
  const sql = "DELETE FROM productos WHERE id = ?";

  conexion.query(sql, [id], (error, resultado) => {
    if (error) {
      console.error("Error al eliminar:", error);
      return res.status(500).json({ mensaje: "Error al eliminar el producto" });
    }
    res.json({ mensaje: "Producto eliminado correctamente" });
  });
});

// ==========================================
// RUTAS DE CONTACTO (MYSQL)
// ==========================================

// 5. Registrar un nuevo mensaje de contacto (POST)
app.post("/contacto", (req, res) => {
  const { nombre, asunto, mensaje } = req.body;
  const correo = req.body.correo || req.body.email;

  if (!nombre || !correo || !asunto || !mensaje) {
    return res.status(400).json({ mensaje: "Todos los campos son obligatorios" });
  }

  const sql = "INSERT INTO contactos (nombre, correo, asunto, mensaje) VALUES (?, ?, ?, ?)";
  const valores = [nombre, correo, asunto, mensaje];

  conexion.query(sql, valores, (error, resultado) => {
    if (error) {
      console.error("Error al guardar mensaje de contacto:", error);
      return res.status(500).json({ mensaje: "Error al registrar el mensaje de contacto" });
    }

    res.status(201).json({
      mensaje: "Mensaje de contacto enviado con éxito",
      id: resultado.insertId,
    });
  });
});

// 6. Consultar todos los mensajes de contacto (GET)
app.get("/contacto", (req, res) => {
  const sql =
    "SELECT id, nombre, correo AS email, asunto, mensaje, fecha AS fecha_registro FROM contactos ORDER BY fecha DESC";

  conexion.query(sql, (error, resultados) => {
    if (error) {
      console.error("Error al consultar mensajes de contacto:", error);
      return res.status(500).json({ mensaje: "Error al consultar los mensajes de contacto" });
    }
    res.json(resultados);
  });
});

// 7. Eliminar un mensaje de contacto (DELETE)
app.delete("/contacto/:id", autenticarAdministradorContacto, (req, res) => {
  const id = req.params.id;
  const sql = "DELETE FROM contactos WHERE id = ?";

  conexion.query(sql, [id], (error, resultado) => {
    if (error) {
      console.error("Error al eliminar mensaje de contacto:", error);
      return res.status(500).json({ mensaje: "Error al eliminar el mensaje de contacto" });
    }
    res.json({ mensaje: "Mensaje eliminado correctamente" });
  });
});

// ==========================================
// RUTAS DE RESEÑAS DE PRODUCTOS (MONGODB - NoSQL)
// ==========================================

// 8. Obtener todas las reseñas (READ)
app.get("/resenas", async (req, res) => {
  try {
    const resenas = await Resena.find().sort({ fecha: -1 });
    res.json(resenas);
  } catch (error) {
    console.error("Error al consultar reseñas:", error);
    res.status(500).json({ mensaje: "Error al consultar las reseñas" });
  }
});

// 9. Crear una nueva reseña (CREATE)
app.post("/resenas", async (req, res) => {
  try {
    const { producto, cliente, calificacion, comentario, etiquetas, detalles } = req.body;

    if (!producto || !cliente || !calificacion || !comentario) {
      return res.status(400).json({ mensaje: "Producto, cliente, calificación y comentario son obligatorios" });
    }

    const nuevaResena = new Resena({
      producto,
      cliente,
      calificacion: Number(calificacion),
      comentario,
      etiquetas: Array.isArray(etiquetas) ? etiquetas : [],
      detalles: {
        pros: detalles?.pros || "",
        contras: detalles?.contras || "",
      },
    });

    const resenaGuardada = await nuevaResena.save();

    res.status(201).json({
      mensaje: "Reseña registrada correctamente",
      id: resenaGuardada._id,
      documento: resenaGuardada,
    });
  } catch (error) {
    console.error("Error al crear reseña:", error);
    res.status(500).json({ mensaje: "Error al guardar la reseña" });
  }
});

// 10. Actualizar una reseña existente por su _id (UPDATE)
app.put("/resenas/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const { producto, cliente, calificacion, comentario, etiquetas, detalles } = req.body;

    const resenaActualizada = await Resena.findByIdAndUpdate(
      id,
      {
        producto,
        cliente,
        calificacion: Number(calificacion),
        comentario,
        etiquetas: Array.isArray(etiquetas) ? etiquetas : [],
        detalles: {
          pros: detalles?.pros || "",
          contras: detalles?.contras || "",
        },
      },
      { new: true, runValidators: true },
    );

    if (!resenaActualizada) {
      return res.status(404).json({ mensaje: "Reseña no encontrada" });
    }

    res.json({
      mensaje: "Reseña actualizada correctamente",
      documento: resenaActualizada,
    });
  } catch (error) {
    console.error("Error al actualizar reseña:", error);
    res.status(500).json({ mensaje: "Error al actualizar la reseña" });
  }
});

// 11. Eliminar una reseña por su _id (DELETE)
app.delete("/resenas/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const resenaEliminada = await Resena.findByIdAndDelete(id);

    if (!resenaEliminada) {
      return res.status(404).json({ mensaje: "Reseña no encontrada" });
    }

    res.json({ mensaje: "Reseña eliminada correctamente" });
  } catch (error) {
    console.error("Error al eliminar reseña:", error);
    res.status(500).json({ mensaje: "Error al eliminar la reseña" });
  }
});

// Iniciar servidor en el puerto 3000
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});