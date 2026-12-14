import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/lib/password';
import {
  getClientIp,
  isSecureRequest,
  signSessionToken,
  verifySessionToken,
} from '../src/lib/auth';
import { parsePhoneParts } from '../src/lib/site-config';
import { MAX_IMAGE_BYTES, isCloudinaryConfigured, validateImageFile } from '../src/lib/cloudinary';
import { getEnvVar } from '../src/lib/env';

const TEST_ENV = {
  SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef',
};

describe('Usuarios — Contraseñas (Web Crypto PBKDF2-SHA256)', () => {
  it('genera hashes distintos por salt y verifica correctamente la contraseña', async () => {
    const hashA = await hashPassword('ClaveSegura2026!');
    const hashB = await hashPassword('ClaveSegura2026!');

    assert.match(hashA, /^pbkdf2_sha256\$100000\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    assert.notEqual(hashA, hashB, 'Cada hash debe usar un salt aleatorio único');
    assert.equal(await verifyPassword('ClaveSegura2026!', hashA), true);
    assert.equal(await verifyPassword('ClaveIncorrecta!', hashA), false);
  });

  it('rechaza hashes con formato inválido o alterados', async () => {
    const valid = await hashPassword('PasswordValida123');
    const tampered = `${valid.slice(0, -2)}AA`;

    assert.equal(await verifyPassword('PasswordValida123', tampered), false);
    assert.equal(await verifyPassword('PasswordValida123', 'bcrypt$invalid'), false);
    assert.equal(await verifyPassword('PasswordValida123', 'pbkdf2_sha256$500$aa$bb'), false);
    assert.equal(await verifyPassword('PasswordValida123', 'pbkdf2_sha256$999999$aa$bb'), false);
  });
});

describe('Usuarios — Sesión JWT (jose) e IP en Cloudflare', () => {
  it('firma y verifica un token JWT válido con el usuarioId', async () => {
    const token = await signSessionToken(42, TEST_ENV);
    const uid = await verifySessionToken(token, TEST_ENV);
    assert.equal(uid, 42);
  });

  it('rechaza tokens manipulados o firmados con otro secreto', async () => {
    const token = await signSessionToken(7, TEST_ENV);
    const wrongEnv = {
      SESSION_SECRET: 'fedcba9876543210fedcba9876543210fedcba9876543210',
    };

    assert.equal(await verifySessionToken(token, wrongEnv), null);
    assert.equal(await verifySessionToken(`${token}x`, TEST_ENV), null);
    assert.equal(await verifySessionToken('no-es-un-jwt', TEST_ENV), null);
  });

  it('prioriza CF-Connecting-IP sobre X-Forwarded-For para rate-limiting', () => {
    const reqCf = new Request('https://www.afmcontadores.com/api/auth/login', {
      headers: {
        'cf-connecting-ip': '203.0.113.45',
        'x-forwarded-for': '198.51.100.10, 10.0.0.1',
      },
    });
    assert.equal(getClientIp(reqCf), '203.0.113.45');

    const reqForwarded = new Request('https://www.afmcontadores.com/api/auth/login', {
      headers: {
        'x-forwarded-for': '198.51.100.10, 10.0.0.1',
      },
    });
    assert.equal(getClientIp(reqForwarded), '198.51.100.10');

    const reqNone = new Request('http://localhost:4321/api/auth/login');
    assert.equal(getClientIp(reqNone), '0.0.0.0');
  });

  it('detecta correctamente si la petición usa HTTPS (directo o por proxy)', () => {
    assert.equal(isSecureRequest(new Request('https://www.afmcontadores.com/admin')), true);
    assert.equal(
      isSecureRequest(
        new Request('http://internal/admin', { headers: { 'x-forwarded-proto': 'https' } }),
      ),
      true,
    );
    assert.equal(isSecureRequest(new Request('http://localhost:4321/admin')), false);
  });
});

describe('Usuarios — Configuración de contacto y validación de fotografía', () => {
  it('formatea teléfonos mexicanos de 10 y 12 dígitos para tel: y WhatsApp', () => {
    const local10 = parsePhoneParts('921 255 2550');
    assert.equal(local10.local, '921 255 2550');
    assert.equal(local10.intl, '+52 921 255 2550');
    assert.equal(local10.telHref, 'tel:+529212552550');
    assert.equal(local10.waHref, 'https://wa.me/529212552550');

    const intl12 = parsePhoneParts('+52 921 255 2550');
    assert.equal(intl12.local, '921 255 2550');
    assert.equal(intl12.telHref, 'tel:+529212552550');
    assert.equal(intl12.waHref, 'https://wa.me/529212552550');
  });

  it('acepta imágenes válidas JPG, PNG, WebP y AVIF por magic bytes incluso sin MIME', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
    ]);
    const avif = new Uint8Array([
      0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0,
    ]);

    assert.equal(
      await validateImageFile(new File([jpeg], 'foto.jpg', { type: 'application/octet-stream' })),
      null,
    );
    assert.equal(await validateImageFile(new File([png], 'foto.png', { type: '' })), null);
    assert.equal(await validateImageFile(new File([webp], 'foto.webp', { type: '' })), null);
    assert.equal(await validateImageFile(new File([avif], 'foto.jpg', { type: 'image/jpg' })), null);
  });

  it('rechaza archivos vacíos, mayores a 3.5 MB o archivos falsos renombrados a .jpg', async () => {
    const empty = new File([], 'vacio.jpg', { type: 'image/jpeg' });
    assert.match((await validateImageFile(empty)) ?? '', /vacío/i);

    const fake = new File(['<script>alert(1)</script>'], 'falsa.jpg', { type: 'image/jpeg' });
    assert.match((await validateImageFile(fake)) ?? '', /no corresponde/i);

    const oversized = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], 'pesada.jpg', {
      type: 'image/jpeg',
    });
    assert.match((await validateImageFile(oversized)) ?? '', /3\.5 MB/i);
  });

  it('lee correctamente variables numéricas de Cloudflare Pages (ej. CLOUDINARY_API_KEY)', () => {
    const cfRuntimeEnv = {
      CLOUDINARY_CLOUD_NAME: 'demo-cloud',
      CLOUDINARY_API_KEY: 439878513524872,
      CLOUDINARY_API_SECRET: 'secret-value',
    };

    assert.equal(getEnvVar(cfRuntimeEnv, 'CLOUDINARY_API_KEY'), '439878513524872');
    assert.equal(isCloudinaryConfigured(cfRuntimeEnv), true);
  });
});
