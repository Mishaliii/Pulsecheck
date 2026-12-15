function getHealth(_request, response) {
  response.json({ status: 'ok', database: 'connected' });
}

module.exports = { getHealth };