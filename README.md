# Shared Expenses

Divide los gastos de un grupo y dice quién le paga a quién, con la menor cantidad de pagos posible.

[Abrir la aplicación](https://joancalderon1809.github.io/shared-expenses/)

![CI](https://github.com/joancalderon1809/shared-expenses/actions/workflows/ci.yml/badge.svg)

![Cinco amigos y los cuatro pagos que arreglan las cuentas](docs/images/grupo.png)

## Qué hace

- Reparte cada gasto entre quienes participaron, sin perder céntimos.
- Calcula los pagos finales y los dibuja.
- Comparte el grupo con un enlace. No pide cuenta ni guarda nada en un servidor.

## El problema interesante

La solución común empareja a quien más debe con quien más le deben. Funciona, pero a veces pide pagos de más.

Un subgrupo de *k* personas cuyos saldos suman cero se arregla con *k − 1* pagos. Entonces, el mínimo se logra al partir el grupo en la mayor cantidad de subgrupos que sumen cero. `src/split.ts` lo resuelve con programación dinámica sobre conjuntos de personas.

El costo se duplica con cada persona, así que el cálculo exacto se usa hasta 14 personas con saldo pendiente. Con más, se emparejan los mayores.

## Cómo ejecutarlo

```bash
npm install
npm run dev
npm test
```

Las pruebas comparan el resultado con una búsqueda exhaustiva en 300 grupos al azar.

## Limitaciones

- El enlace lleva una copia. Si alguien agrega un gasto, debe compartirlo otra vez.
- Una sola moneda: soles.

Hecho con TypeScript y React. Licencia MIT.
