const API_URL = 
window.location.hostname === "localhost" ||
window.location.hostname === "127.0.0.1" ||
window.location.protocol === "file:"
 ? "http://localhost:3000"
 : "https://proyecto-bd1-slg1.onrender.com";

// Elementos del DOM
const listaProductos = document.getElementById("listaProductos");
const formulario = document.getElementById("formularioProducto");
const productoId = document.getElementById("productoId");
const imagenUrlActualinput = document.getElementById("imagenUrlActual");
const nombreInput = document.getElementById("nombre");
const precioInput = document.getElementById("precio");
const stockInput = document.getElementById("stock");
const imagenArchivoInput = document.getElementById("imagenArchivo");
const contenedorVistaPrevia = document.getElementById("contenedorVistaPrevia");
const vistaPrevia = document.getElementById("vistaPrevia");
const textoVistaPrevia = document.getElementById("textoVistaPrevia");
const btnGuardar = document.getElementById("btnGuardar");
const btnCancelar = document.getElementById("btnCancelar");
const tituloFormulario = document.getElementById("tituloFormulario");
const formContacto = document.getElementById("formularioContacto");

// Guardamos los productos en memoria para cargarlos facilmente al editar

let productosMemoria = [];

// Imagen SVG por defecto cuando un producto no tiene imagen subida a cloudinary

const IMAGEN_POR_DEFECTO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 24 24">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#1e3a8a"/>
        </linearGradient>
      </defs>

      <rect width="400" height="280" fill="url(#bg)"/>
      <rect x="135" y="70" width="130" height="90" rx="10" fill="none" stroke="#60a5fa" stroke-widht="4"/>
      <rect x1="135" y1="70" x2="255" y2="180" stroke="#60a5fa" stroke-width="4" stroke-lineacap="round"/>
      <line x1="200" y1"160" x2"200" y2="180" stroke="#60a5fa" stroke-width="4"/>
      <text x="200" y="220" font-family="Arial, sans-serif" font-size="15" fill="#93c5fd" text-anchor="middle"
        Mi tienda Tech - Sin imagen
      </text>
    </svg>

  `);

  function convertirArchivoABase64(archivo){
    return new Promise((resolve,reject) => {
      const lector = new FileReader();
      lector.onload= () => resolve(lector.resolve);
      lector.onerror = (error) => reject(error);
      lector.readAsDataURL(archivo)
    })
  }


  // Mostar vista previas inmediata cuando el usuario escoje una imagen de su pc
if (imagenUrlActualinput) {
  imagenArchivoInput.addEventListener("change", async (e) => {
    const archivo = e.target.files[0];
    if (!archivo) return;

    const base64 = await convertirArchivoABase64(archivo);
    vistaPrevia.src = base64;
    contenedorVistaPrevia.style.display = "flex";

  })
}


// 1. Función para consultar los productos y mostrarlos en el DOM (READ)
async function cargarProductos() {
  if (!listaProductos) return;

  try {
    const respuesta = await fetch(`${API_URL}/productos`);
    const productos = await respuesta.json();
    productosMemoria = Array.isArray(productos) ? productos: [];

    listaProductos.innerHTML = "";

    if (productos.length === 0) {
      listaProductos.innerHTML = "<p style='color: #64748b;'>No hay productos registrados.</p>";
      return;
    }

    productosMemoria.forEach((producto) => {
      const elemento = document.createElement("div");
      elemento.classList.add("producto");

      elemento.innerHTML = `
        <div>
          <h3>${producto.nombre}</h3>
          <p class="producto-precio">Precio: $${producto.precio}</p>
          <p>Stock: ${producto.stock} unidades</p>
        </div>
        <div class="acciones">
          <button class="btn-editar" onclick="cargarEnFormulario(${producto.id}, '${producto.nombre}', ${producto.precio}, ${producto.stock})">Editar</button>
          <button class="btn-eliminar" onclick="eliminarProducto(${producto.id})">Eliminar</button>
        </div>
      `;

      listaProductos.appendChild(elemento);
    });
  } catch (error) {
    console.error("Error al cargar productos:", error);
  }
}

// 2. Cargar datos del producto en el formulario para editar (UPDATE - Paso 1)
function cargarEnFormulario(id) {
  const producto = productosMemoria.find((p)=> p.id === id);
  if (!producto) return;

  productoId.value = producto.id;
  nombreInput.value = producto.nombre;
  precioInput.value = producto.precio;
  stockInput.value = producto.stock;
  imagenUrlActualinput.value = producto.imagen_url ||"";
  if (imagenArchivoInput) imagenArchivoInput.value = "";

  if (producto.imagen_url && contenedorVistaPrevia) {
    vistaPreviaImagen.src = producto.imagen_url;
    textoVistaPrevia.textContent = "imagen actual en Cloudinary (elige otra si deseas cambiar)";
    contenedorVistaPrevia.style.display = "none";
  } else if (contenedorVistaPrevia) {
    contenedorVistaPrevia.style.display = "none";
  }

  tituloFormulario.textContent = "Editar Producto";
  btnGuardar.textContent = "Actualizar Producto";
  btnCancelar.style.display = "block";
  nombreInput.focus();
}


// Cancelar edición y restaurar formulario
function cancelarEdicion() {
  if (!formulario) return
  formulario.reset();
  productoId.value = "";

  if (imagenUrlActualinput) imagenUrlActualinput.value = "";
  if (contenedorVistaPrevia) contenedorVistaPrevia.style.display = "none";
  tituloFormulario.textContent = "Registrar Producto";
  btnGuardar.textContent = "Guardar Producto";
  btnCancelar.style.display = "none";
}

if (btnCancelar) {
  btnCancelar.addEventListener("click", cancelarEdicion);
}

// 3. Guardar o Actualizar según si hay un ID seleccionado (CREATE o UPDATE)
if (formulario) {
  formulario.addEventListener("submit", async (event) => {
    event.preventDefault(); // Evitar que la página se recargue

    const id = productoId.value;
    const nombre = nombreInput.value;
    const precio = precioInput.value;
    const stock = stockInput.value;

    try {
      if (id) {
        // MODO ACTUALIZAR (PUT)
        await fetch(`${API_URL}/productos/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, precio, stock }),
        });
      } else {
        // MODO CREAR (POST)
        await fetch(`${API_URL}/productos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, precio, stock }),
        });
      }

      cancelarEdicion(); // Limpiar formulario y restaurar botones
      cargarProductos(); // Refrescar la lista en pantalla
    } catch (error) {
      console.error("Error al guardar el producto:", error);
    }
  });
}

// 4. Eliminar un producto (DELETE)
async function eliminarProducto(id) {
  const confirmar = confirm("¿Deseas eliminar este producto de la base de datos?", id);
  if (!confirmar) return;

  try {
    await fetch(`${API_URL}/productos/${id}`, {
      method: "DELETE",
    });

    // Si estábamos editando ese mismo producto, cancelamos la edición
    if (productoId.value == id) {
      cancelarEdicion();
    }

    cargarProductos(); // Refrescar la lista en pantalla
  } catch (error) {
    console.error("Error al eliminar producto:", error);
  }
}

// 5. Formulario de contacto (demostrativo en contacto.html)
if (formContacto) {
  formContacto.addEventListener("submit", (e) => {
    e.preventDefault();
    alert("¡Mensaje de contacto enviado con éxito!");
    formContacto.reset();
  });
}

// Llamado inicial al cargar la página
cargarProductos();