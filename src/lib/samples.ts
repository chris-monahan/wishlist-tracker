// Two small drawings used wherever made-up content needs a picture.

export const COFFEE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 200"><rect width="350" height="200" fill="#e7d9c3"/>' +
  '<ellipse cx="175" cy="170" rx="96" ry="10" fill="#d6c5aa"/>' +
  '<path d="M140 97 128 160q-1 8 8 8h78q9 0 8-8l-12-63z" fill="#f7f1e6" stroke="#5b4a3a" stroke-width="3" stroke-linejoin="round"/>' +
  '<path d="M133 136h84l4 24q1 6-7 6h-78q-8 0-7-6z" fill="#6b4630"/>' +
  '<path d="M122 52h106l-32 43h-42z" fill="#a3352c" stroke="#5b4a3a" stroke-width="3" stroke-linejoin="round"/>' +
  '<rect x="146" y="93" width="58" height="7" rx="3" fill="#5b4a3a"/>' +
  '<path d="M160 40q-6-10 0-18M178 40q-6-10 0-18M196 40q-6-10 0-18" fill="none" stroke="#b7a488" stroke-width="3" stroke-linecap="round"/></svg>';

export const LAMP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 200"><rect width="350" height="200" fill="#dce6d8"/>' +
  '<path d="M60 176h230" stroke="#5b4a3a" stroke-width="4" stroke-linecap="round"/>' +
  '<rect x="150" y="164" width="70" height="12" rx="4" fill="#2e5b45"/>' +
  '<path d="M185 164 150 100l52-44" fill="none" stroke="#5b4a3a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<path d="M188 40l44 34-34 20q-22-14-10-54z" fill="#a3352c" stroke="#5b4a3a" stroke-width="3" stroke-linejoin="round"/>' +
  '<path d="M214 96l22 46h-58z" fill="#f7e9b0" opacity=".7"/></svg>';

export const asDataUri = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;
