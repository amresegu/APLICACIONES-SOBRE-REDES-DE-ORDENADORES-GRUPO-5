// Prueba de concurrencia: varias personas reservan la misma hora a la vez.
// Necesita una MySQL/MariaDB REAL y VACIA de pruebas (NUNCA la de Aiven: borra las tablas).
// Se salta sola si no se define TEST_DB_HOST, asi "npm test" no cambia para el resto del equipo.
//
// Ejemplo (PowerShell):
//   $env:TEST_DB_HOST="127.0.0.1"; $env:TEST_DB_USER="root"; $env:TEST_DB_PASSWORD="..."; $env:TEST_DB_NAME="test_aro"
//   npm test -- concurrencia
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'module';
import crypto from 'crypto';

const require = createRequire(import.meta.url);
const hayBD = Boolean(process.env.TEST_DB_HOST);

describe.skipIf(!hayBD)('Reservas simultaneas sobre la misma hora', () => {
  let app, sequelize, request;
  const nombres = ['concur_uno', 'concur_dos', 'concur_tres', 'concur_cuatro'];
  const tokens = [];
  const animales = [];

  beforeAll(async () => {
    process.env.DB_HOST = process.env.TEST_DB_HOST;
    process.env.DB_PORT = process.env.TEST_DB_PORT || '3306';
    process.env.DB_NAME = process.env.TEST_DB_NAME || 'test_aro';
    process.env.DB_USER = process.env.TEST_DB_USER || 'root';
    process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD || '';
    process.env.DB_SSL = 'false';

    request = require('supertest');
    sequelize = require('../../config/database');
    app = require('../../index.js');

    await sequelize.sync({ force: true });

    for (const nombre of nombres) {
      await request(app).post('/registro').send({ nombre, tlf: '600000000', contrasenia: 'Abcdef1!' });
      const login = await request(app).post('/login').send({ nombre, contrasenia: 'Abcdef1!' });
      tokens.push(login.body.token);
      await request(app).post('/registrarAnimal').set('Authorization', `Bearer ${login.body.token}`)
        .send({ nombreAnimal: `Perro_${nombre}`, raza: 'Mestizo', edad: 3, peso: 10 });
      const lista = await request(app).get('/animales').set('Authorization', `Bearer ${login.body.token}`);
      animales.push(lista.body[0].id);
    }
  });

  afterAll(async () => {
    if (sequelize) await sequelize.close();
  });

  async function reservarTodosA(fecha, horainicio) {
    return Promise.all(tokens.map((token, i) =>
      request(app).post('/reservas')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ idAnimal: animales[i], fecha, horainicio, servicios: ['1'] })
    ));
  }

  it('con 4 peticiones simultaneas a la misma hora solo una se crea (201) y las demas dan 409', async () => {
    const respuestas = await reservarTodosA('2030-06-04', '10:00');
    const estados = respuestas.map((r) => r.status).sort();

    expect(estados).toEqual([201, 409, 409, 409]);

    const [filas] = await sequelize.query(
      "SELECT COUNT(*) AS total FROM reservas WHERE fecha = '2030-06-04' AND horainicio = '10:00:00'"
    );
    expect(Number(filas[0].total)).toBe(1);
  });

  it('repetido varias veces nunca genera doble reserva ni errores 500', async () => {
    for (let dia = 5; dia <= 9; dia++) {
      const fecha = `2030-06-${String(dia).padStart(2, '0')}`;
      const respuestas = await reservarTodosA(fecha, '11:00');
      const estados = respuestas.map((r) => r.status);

      expect(estados.filter((s) => s === 201)).toHaveLength(1);
      expect(estados.every((s) => s === 201 || s === 409)).toBe(true);
    }
  });
});
