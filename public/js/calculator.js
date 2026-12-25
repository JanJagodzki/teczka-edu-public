(function (root) {
  'use strict';
  function calculate(source, mode = 'DEG') {
    if (typeof source !== 'string' || source.length > 300) {
      throw Error('Wpisz krótsze działanie.');
    }
    const text = source
      .replace(/,/g, '.')
      .replace(/×/g, '*')
      .replace(/[÷:]/g, '/')
      .replace(/π/g, 'pi')
      .replace(/−/g, '-');
    const tokens = [];
    let offset = 0;
    while (offset < text.length) {
      if (/\s/.test(text[offset])) {
        offset++;
        continue;
      }
      const m = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|^[a-z]+|^[()+\-*/^%]/i.exec(
        text.slice(offset)
      );
      if (!m) {
        throw Error('Nieznany znak w działaniu.');
      }
      tokens.push(m[0].toLowerCase());
      offset += m[0].length;
    }
    let i = 0;
    const peek = () => tokens[i];
    const take = () => tokens[i++];
    const funcs = {
      sin: (x) => Math.sin(mode === 'DEG' ? (x * Math.PI) / 180 : x),
      cos: (x) => Math.cos(mode === 'DEG' ? (x * Math.PI) / 180 : x),
      tan: (x) => {
        const a = mode === 'DEG' ? (x * Math.PI) / 180 : x;
        if (Math.abs(Math.cos(a)) < 1e-12) {
          throw Error('Tangens nie istnieje dla tego kąta.');
        }
        return Math.tan(a);
      },
      sqrt: Math.sqrt,
      ln: Math.log,
      log: Math.log10,
      abs: Math.abs,
      exp: Math.exp,
    };
    function primary() {
      const t = take();
      if (t === undefined) {
        throw Error('Uzupełnij działanie.');
      }
      let value;
      if (t === '(') {
        value = expression();
        if (take() !== ')') {
          throw Error('Domknij nawias.');
        }
      } else if (t === 'pi') {
        value = Math.PI;
      } else if (t === 'e') {
        value = Math.E;
      } else if (Object.hasOwn(funcs, t)) {
        if (take() !== '(') {
          throw Error('Po funkcji dodaj nawias.');
        }
        value = funcs[t](expression());
        if (take() !== ')') {
          throw Error('Domknij nawias.');
        }
      } else if (/^(?:\d|\.)/.test(t)) {
        value = Number(t);
      } else {
        throw Error('Nieprawidłowe działanie.');
      }
      while (peek() === '%') {
        take();
        value /= 100;
      }
      return value;
    }
    function power() {
      let v = primary();
      if (peek() === '^') {
        take();
        v = v ** unary();
      }
      return v;
    }
    function unary() {
      if (peek() === '+') {
        take();
        return unary();
      }
      if (peek() === '-') {
        take();
        return -unary();
      }
      return power();
    }
    function product() {
      let v = unary();
      while (peek() === '*' || peek() === '/') {
        const op = take();
        const n = unary();
        v = op === '*' ? v * n : v / n;
      }
      return v;
    }
    function expression() {
      let v = product();
      while (peek() === '+' || peek() === '-') {
        const op = take();
        const n = product();
        v = op === '+' ? v + n : v - n;
      }
      return v;
    }
    const result = expression();
    if (i !== tokens.length) {
      throw Error('Między liczbą i nawiasem użyj ×.');
    }
    if (!Number.isFinite(result)) {
      throw Error('Wynik nie istnieje w liczbach rzeczywistych.');
    }
    return Math.abs(result) < 1e-14 ? 0 : Number(result.toPrecision(12));
  }
  root.TeczkaMath = { calculate };
  if (typeof module !== 'undefined') {
    module.exports = root.TeczkaMath;
  }
})(globalThis);
