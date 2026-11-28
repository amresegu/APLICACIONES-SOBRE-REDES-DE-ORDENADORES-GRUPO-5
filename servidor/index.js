require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const sequelize = require('./config/database');

//require('./src/models/user.model');
const Usuario = require('./src/models/user.model');
require('./src/models/animal.model');
require('./src/models/reserva.model');
require('./src/models/blacklist.model'); 
require('./src/models/resena.model');
require('./src/models/idempotencia.model');
require('./src/models/config.model');    

const authRoutes = require('./src/routes/auth.routes');
const serviciosRoutes = require('./src/routes/servicios.routes');
const animalesRoutes = require('./src/routes/animales.routes');
const reservasRoutes = require('./src/routes/reservas.routes');
const resenasRoutes = require('./src/routes/resenas.routes');
const peluqueroRoutes = require('./src/routes/peluquero.routes');

const app = express();

// En Render hay un proxy delante del servidor: sin esto, req.ip seria siempre la IP del proxy
// y el limitador de intentos de login/registro contaria a todos los usuarios como uno solo.
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

app.use(cors()); 
app.use(express.json());

app.get('/', (req, res) => {
    res.json({ mensaje: '¡API REST levantada y conectada a Aiven!' });
});

app.use(authRoutes);
app.use(serviciosRoutes);
app.use(animalesRoutes);
app.use(reservasRoutes);
app.use(resenasRoutes);
app.use(peluqueroRoutes);

//pa ponerle el rol de peluquero a ese usuario
const PELUQUEROS_FIJOS = ['peluquero1'];

async function iniciarServidor() {
    try {
        await sequelize.authenticate();
        console.log('✅ Conexión con Aiven establecida correctamente.');
        //await sequelize.sync({ alter: true });
        await sequelize.sync({ alter: { drop: false } });
        await Usuario.update({ rol: 'peluquero' }, { where: { nombre: PELUQUEROS_FIJOS } });
        console.log('✅ Tablas sincronizadas correctamente.');
        app.listen(PORT, () => console.log(`🚀 Servidor en http://localhost:${PORT}`));
    } catch (error) {
        console.error('❌ Error al iniciar el servidor o conectar a la BBDD:', error);
    }
}

if (require.main === module) {
    iniciarServidor();
}

module.exports = app;