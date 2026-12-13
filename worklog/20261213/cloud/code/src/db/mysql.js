'use strict';

const mysql = require('mysql2/promise');

let pool = null;

function configured() {
  return Boolean(
    process.env.RDS_HOST &&
      process.env.RDS_USER &&
      process.env.RDS_PASSWORD &&
      process.env.RDS_DATABASE,
  );
}

function getPool() {
  if (!configured()) {
    throw new Error('RDS is not configured (RDS_HOST / RDS_USER / RDS_PASSWORD / RDS_DATABASE)');
  }
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.RDS_HOST,
      port: Number(process.env.RDS_PORT || 3306),
      user: process.env.RDS_USER,
      password: process.env.RDS_PASSWORD,
      database: process.env.RDS_DATABASE,
      connectionLimit: Number(process.env.RDS_POOL_SIZE || 5),
      connectTimeout: 3000,
      waitForConnections: true,
      enableKeepAlive: true,
      charset: 'utf8mb4',
    });
  }
  return pool;
}

async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

async function transaction(fn) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      /* noop */
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function close() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = { configured, getPool, query, transaction, close };
