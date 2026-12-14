  const servicios = [
    { nombre: "Decoración básica", categoria: "Decoración", unidad: "evento", precioBase: 450000, incluye: "Montaje de fondo y mesa principal." },
    { nombre: "Sonido para evento", categoria: "Sonido", unidad: "evento", precioBase: 350000, minimo: 300000, maximo: 500000, incluye: "Parlantes, consola, micrófono y operador.", responsableId: 1 },
    { nombre: "Luces ambientales", categoria: "Luces", unidad: "módulo", precioBase: 55000, incluye: "Módulo LED con montaje." },
    { nombre: "Arreglo floral", categoria: "Flores", unidad: "arreglo", precioBase: null, incluye: "Diseño floral según el evento." },
    { nombre: "Fotografía", categoria: "Fotografía", unidad: "hora", precioBase: 140000, incluye: "Cobertura y entrega digital." },
    { nombre: "Silla para evento", categoria: "Alquiler", unidad: "silla", precioBase: 4500, incluye: "Alquiler durante el evento." },
    { nombre: "Mesa para evento", categoria: "Alquiler", unidad: "mesa", precioBase: 18000, incluye: "Alquiler durante el evento." },
  ];
export function inicial(tia) {
 return {marca:{nombre:tia?"Serrano’s":"Happy Day",actividad:tia?"Floristería · Alquiler":"Piñatería · Decoración",contacto:"",condiciones:"",margen:null},
 catalogo:servicios.map((s,i)=>({...s,id:i+1,activo:true,ejemplo:true,minimo:s.minimo??null,maximo:s.maximo??null,personas:null,costoUnidad:null,tarifa:null,horas:null,responsables:[],equipo:""})).filter(s=>tia||[1,4,6,7].includes(s.id)),
 personal:[],plantillas:[],lista:[],reservas:[],historial:[],siguiente:1}
}

// Se integra al leer y queda persistido con la próxima escritura del negocio.
export function catalogoHappy(e){
 if(e.catalogoHD1)return
 const ejemplos=inicial(false).catalogo.map(x=>JSON.stringify(x))
 const propios=e.catalogo.filter(x=>!ejemplos.includes(JSON.stringify(x)))
 const productos=[
 ["Encapsulado personalizado",30000],
 ["Encapsulado personalizado + 3 helios",45000],
 ["Base números",18000],
 ["Base de globos metálicos personalizada",20000],
 ["Burbuja · Ballon’s Inside personalizada",35000],
 ...[1,3,7,12,20].map((n,i)=>[n===1?"1 rosa eterna":n+" rosas eternas",[12000,18000,35000,48000,80000][i]]),
 ["Decoración de zona de fotos",300000]
 ]
 e.catalogo=productos.map(([nombre,precioBase],i)=>({
  id:101+i,nombre,precioBase,desde:i===10,encapsulado:i===0,
  categoria:i<5?"Centros de mesa":i<10?"Rosas eternas":"Zona de fotos",
  unidad:i<5?"centro":i<10?"ramo":"decoración",incluye:nombre,
  activo:true,ejemplo:false,minimo:null,maximo:null,personas:null,costoUnidad:null,
  tarifa:null,horas:null,responsables:[],equipo:""
 })).concat(propios)
 e.catalogoHD1=true
}
