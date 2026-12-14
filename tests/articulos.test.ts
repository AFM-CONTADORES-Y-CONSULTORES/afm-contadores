import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateReadingMinutes,
  extractVisibleSummary,
  generateSlugBase,
  renderTiptapJsonToSafeHtml,
} from '../src/lib/articles-content';
import { calcularIsr2026 } from '../src/lib/isr';

describe('Artículos — Slugs, lectura y extracto automático', () => {
  it('normaliza títulos en español con acentos, eñes y símbolos a slugs válidos', () => {
    assert.equal(
      generateSlugBase('Declaración Anual 2026: Guía para PyMEs y Nóminas'),
      'declaracion-anual-2026-guia-para-pymes-y-nominas',
    );
    assert.equal(generateSlugBase('   !!!   '), 'articulo');
    assert.ok(generateSlugBase('a'.repeat(200)).length <= 150);
  });

  it('calcula minutos de lectura con mínimo de 1 minuto (200 palabras/min)', () => {
    assert.equal(calculateReadingMinutes('<p>Texto corto</p>'), 1);
    const words450 = Array.from({ length: 450 }, () => 'impuesto').join(' ');
    assert.equal(calculateReadingMinutes(`<p>${words450}</p>`), 3);
  });

  it('usa el resumen manual cuando existe y genera extracto automático si está vacío', () => {
    assert.equal(
      extractVisibleSummary('Resumen personalizado', '<p>Cuerpo del artículo</p>'),
      'Resumen personalizado',
    );

    const longBody = `<p>${'Información fiscal actualizada para empresas mexicanas. '.repeat(6)}</p>`;
    const autoSummary = extractVisibleSummary('', longBody, 140);
    assert.ok(autoSummary.length <= 140);
    assert.ok(autoSummary.endsWith('…'));
  });
});

describe('Artículos — Renderizado seguro de Tiptap JSON y control de tamaño de imágenes', () => {
  it('renderiza encabezados, formato, enlaces seguros, listas, citas y tablas con thead/tbody', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Puntos clave' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Revisa el ' },
            {
              type: 'text',
              text: 'portal del SAT',
              marks: [
                { type: 'bold' },
                { type: 'link', attrs: { href: 'https://www.sat.gob.mx' } },
              ],
            },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableHeader',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Concepto' }] }],
                },
                {
                  type: 'tableHeader',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Fecha' }] }],
                },
              ],
            },
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Anual PM' }] }],
                },
                {
                  type: 'tableCell',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: '31 marzo' }] }],
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderTiptapJsonToSafeHtml(doc);
    assert.ok(html.includes('<h2>Puntos clave</h2>'));
    assert.ok(
      html.includes(
        '<a href="https://www.sat.gob.mx" target="_blank" rel="noopener noreferrer"><strong>portal del SAT</strong></a>',
      ),
    );
    assert.ok(html.includes('<table><thead><tr><th><p>Concepto</p></th><th><p>Fecha</p></th></tr></thead><tbody>'));
  });

  it('renderiza imágenes HTTPS con porcentaje de tamaño válido y omite style en 100%', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: {
            src: 'https://cdn.ejemplo.com/grafica.png',
            alt: 'Gráfica ISR',
            width: '50%',
          },
        },
        {
          type: 'image',
          attrs: {
            src: 'https://cdn.ejemplo.com/completa.png',
            alt: 'Completa',
            width: '100%',
          },
        },
      ],
    };

    const html = renderTiptapJsonToSafeHtml(doc);
    assert.ok(
      html.includes(
        '<img src="https://cdn.ejemplo.com/grafica.png" alt="Gráfica ISR" style="width: 50%;" loading="lazy">',
      ),
    );
    assert.ok(
      html.includes(
        '<img src="https://cdn.ejemplo.com/completa.png" alt="Completa" loading="lazy">',
      ),
    );
  });

  it('bloquea XSS en texto, enlaces javascript:, imágenes no HTTPS e inyección CSS en width', () => {
    const maliciousDoc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: '<script>alert(1)</script>' },
            {
              type: 'text',
              text: 'clic aquí',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
          ],
        },
        {
          type: 'image',
          attrs: { src: 'http://inseguro.com/img.jpg', alt: 'HTTP no permitido', width: '50%' },
        },
        {
          type: 'image',
          attrs: { src: 'data:image/svg+xml,<svg onload=alert(1)>', alt: 'Data URI' },
        },
        {
          type: 'image',
          attrs: {
            src: 'https://cdn.ejemplo.com/segura.jpg',
            alt: 'Con CSS malicioso',
            width: '50%; background:url(javascript:alert(1))',
          },
        },
        {
          type: 'image',
          attrs: {
            src: 'https://cdn.ejemplo.com/fuera-rango.jpg',
            alt: 'Fuera de rango',
            width: '5%',
          },
        },
      ],
    };

    const html = renderTiptapJsonToSafeHtml(maliciousDoc);
    assert.equal(html.includes('<script>'), false);
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.equal(html.includes('javascript:'), false);
    assert.equal(html.includes('inseguro.com'), false);
    assert.equal(html.includes('data:image'), false);
    assert.equal(html.includes('background:'), false);
    assert.ok(
      html.includes(
        '<img src="https://cdn.ejemplo.com/segura.jpg" alt="Con CSS malicioso" loading="lazy">',
      ),
    );
    assert.ok(
      html.includes(
        '<img src="https://cdn.ejemplo.com/fuera-rango.jpg" alt="Fuera de rango" loading="lazy">',
      ),
    );
  });
});

describe('Regresión — Calculadora ISR 2026', () => {
  it('calcula correctamente ISR mensual y quincenal según Anexo 8 RMF 2026', () => {
    const mensual = calcularIsr2026(20000, 'mensual');
    assert.equal(mensual.limiteInferior, 17533.65);
    assert.equal(mensual.excedente, 2466.35);
    assert.equal(mensual.porcentaje, 21.36);
    assert.equal(mensual.impuestoMarginal, 526.81);
    assert.equal(mensual.cuotaFija, 1856.84);
    assert.equal(mensual.isrAntesSubsidio, 2383.65);

    const quincenal = calcularIsr2026(10000, 'quincenal');
    assert.equal(quincenal.limiteInferior, 8651.41);
    assert.equal(quincenal.porcentaje, 21.36);
    assert.equal(quincenal.isrAntesSubsidio, 1204.26);
  });
});
