// QUARTZ LAB — Lightweight Syntax-Highlighted Arduino C/C++ Editor

const KEYWORDS = new Set([
  'void', 'int', 'long', 'float', 'double', 'bool', 'boolean', 'byte', 'char', 'short',
  'const', 'static', 'unsigned', 'uint8_t', 'uint16_t', 'uint32_t', 'int16_t', 'String',
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return',
  'true', 'false', 'Servo', 'LiquidCrystal', 'Adafruit_SSD1306'
]);

const BUILTINS = new Set([
  'setup', 'loop', 'pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead',
  'delay', 'delayMicroseconds', 'millis', 'micros', 'tone', 'noTone', 'pulseIn',
  'map', 'constrain', 'abs', 'min', 'max', 'sqrt', 'sin', 'cos', 'pow', 'random',
  'Serial', 'display', 'dht', 'begin', 'print', 'println', 'available', 'read',
  'attach', 'write', 'clearDisplay', 'setCursor', 'clear', 'readTemperature', 'readHumidity'
]);

const CONSTANTS = new Set([
  'HIGH', 'LOW', 'OUTPUT', 'INPUT', 'INPUT_PULLUP', 'LED_BUILTIN',
  'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'PI'
]);

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightArduino(code) {
  const tokenRe = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|^\s*#\w+[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/gm;
  let result = '';
  let last = 0;
  let m;
  while ((m = tokenRe.exec(code)) !== null) {
    result += escapeHtml(code.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('//') || tok.startsWith('/*')) {
      result += `<span class="tok-com">${escapeHtml(tok)}</span>`;
    } else if (/^\s*#/.test(tok)) {
      result += `<span class="tok-pre">${escapeHtml(tok)}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      result += `<span class="tok-str">${escapeHtml(tok)}</span>`;
    } else if (/^\d/.test(tok)) {
      result += `<span class="tok-num">${escapeHtml(tok)}</span>`;
    } else if (KEYWORDS.has(tok)) {
      result += `<span class="tok-kw">${escapeHtml(tok)}</span>`;
    } else if (BUILTINS.has(tok)) {
      result += `<span class="tok-fn">${escapeHtml(tok)}</span>`;
    } else if (CONSTANTS.has(tok)) {
      result += `<span class="tok-con">${escapeHtml(tok)}</span>`;
    } else {
      result += escapeHtml(tok);
    }
    last = tokenRe.lastIndex;
  }
  result += escapeHtml(code.slice(last));
  return result + (code.endsWith('\n') ? ' ' : '');
}

export class CodeEditor {
  constructor(container, onChange) {
    this.container = container;
    this.onChange = onChange;

    this.container.innerHTML = `
      <div class="code-editor-wrap">
        <div class="code-gutter" aria-hidden="true"></div>
        <div class="code-stack">
          <pre class="code-highlight" aria-hidden="true"><code></code></pre>
          <textarea class="code-input" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Arduino C/C++ Code Editor"></textarea>
        </div>
      </div>
    `;

    this.gutter = this.container.querySelector('.code-gutter');
    this.highlightEl = this.container.querySelector('.code-highlight code');
    this.highlightPre = this.container.querySelector('.code-highlight');
    this.textarea = this.container.querySelector('.code-input');

    this.textarea.addEventListener('input', () => {
      this.sync();
      this.onChange?.(this.textarea.value);
    });

    this.textarea.addEventListener('scroll', () => {
      this.highlightPre.scrollTop = this.textarea.scrollTop;
      this.highlightPre.scrollLeft = this.textarea.scrollLeft;
      this.gutter.scrollTop = this.textarea.scrollTop;
    });

    this.textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = this.textarea.selectionStart;
        const end = this.textarea.selectionEnd;
        const val = this.textarea.value;
        this.textarea.value = val.slice(0, start) + '  ' + val.slice(end);
        this.textarea.selectionStart = this.textarea.selectionEnd = start + 2;
        this.sync();
        this.onChange?.(this.textarea.value);
      }
    });
  }

  getValue() { return this.textarea.value; }

  setValue(code) {
    this.textarea.value = code || '';
    this.sync();
  }

  sync() {
    const val = this.textarea.value;
    this.highlightEl.innerHTML = highlightArduino(val);
    const lines = val.split('\n').length;
    this.gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
  }
}
