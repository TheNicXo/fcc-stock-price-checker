'use strict';

const crypto = require('crypto');

const likesByStock = {};

function anonymizeIp(ip) {
  return crypto.createHash('sha256').update(String(ip || '')).digest('hex');
}

async function fetchStock(symbol) {
  const url = `https://stock-price-checker-proxy.freecodecamp.rocks/v1/stock/${encodeURIComponent(symbol)}/quote`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Failed to fetch stock data');
  }
  return response.json();
}

module.exports = function (app) {
  app.route('/api/stock-prices').get(async function (req, res) {
    try {
      const { stock, like } = req.query;
      if (!stock) {
        return res.status(400).json({ error: 'stock query parameter is required' });
      }

      const isLike = like === 'true' || like === true;
      const hashedIp = anonymizeIp(req.ip);
      const stocks = Array.isArray(stock) ? stock.slice(0, 2) : [stock];

      const results = await Promise.all(
        stocks.map(async (sym) => {
          const data = await fetchStock(sym);
          const symbol = (data.symbol || sym).toUpperCase();
          const price = Number(data.latestPrice);

          if (!likesByStock[symbol]) {
            likesByStock[symbol] = new Set();
          }
          if (isLike) {
            likesByStock[symbol].add(hashedIp);
          }

          return {
            stock: symbol,
            price,
            likes: likesByStock[symbol].size
          };
        })
      );

      if (results.length === 1) {
        return res.json({ stockData: results[0] });
      }

      const [first, second] = results;
      return res.json({
        stockData: [
          { stock: first.stock, price: first.price, rel_likes: first.likes - second.likes },
          { stock: second.stock, price: second.price, rel_likes: second.likes - first.likes }
        ]
      });
    } catch (err) {
      res.status(500).json({ error: 'External API error' });
    }
  });
};
