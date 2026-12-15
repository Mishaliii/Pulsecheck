const dns = require('node:dns').promises;
const { BlockList, isIP } = require('node:net');

const blockedAddresses = {
  ipv4: new BlockList(),
  ipv6: new BlockList(),
};
const globalIPv6Addresses = new BlockList();
globalIPv6Addresses.addSubnet('2000::', 3, 'ipv6');

for (const [address, prefix, family] of [
  ['0.0.0.0', 8, 'ipv4'],
  ['10.0.0.0', 8, 'ipv4'],
  ['100.64.0.0', 10, 'ipv4'],
  ['127.0.0.0', 8, 'ipv4'],
  ['169.254.0.0', 16, 'ipv4'],
  ['172.16.0.0', 12, 'ipv4'],
  ['192.0.0.0', 24, 'ipv4'],
  ['192.0.2.0', 24, 'ipv4'],
  ['192.88.99.0', 24, 'ipv4'],
  ['192.168.0.0', 16, 'ipv4'],
  ['198.18.0.0', 15, 'ipv4'],
  ['198.51.100.0', 24, 'ipv4'],
  ['203.0.113.0', 24, 'ipv4'],
  ['224.0.0.0', 4, 'ipv4'],
  ['240.0.0.0', 4, 'ipv4'],
  ['::', 128, 'ipv6'],
  ['::1', 128, 'ipv6'],
  ['fc00::', 7, 'ipv6'],
  ['fe80::', 10, 'ipv6'],
  ['ff00::', 8, 'ipv6'],
  ['2001::', 23, 'ipv6'],
  ['2001:db8::', 32, 'ipv6'],
  ['2002::', 16, 'ipv6'],
  ['3fff::', 20, 'ipv6'],
]) {
  blockedAddresses[family].addSubnet(address, prefix, family);
}

function isPublicAddress(address) {
  const family = isIP(address);
  if (!family) return false;

  if (family === 4) return !blockedAddresses.ipv4.check(address, 'ipv4');

  return globalIPv6Addresses.check(address, 'ipv6')
    && !blockedAddresses.ipv6.check(address, 'ipv6');
}

async function resolvePublicAddresses(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '');
  const family = isIP(host);
  const addresses = family
    ? [{ address: host, family }]
    : await dns.lookup(host, { all: true, verbatim: true });

  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('Monitor URL must resolve only to public IP addresses');
  }

  return addresses;
}

function createPinnedLookup(addresses) {
  return (_hostname, options, callback) => {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }

    const matches = options?.family
      ? addresses.filter(({ family }) => family === options.family)
      : addresses;

    if (options?.all) {
      callback(null, matches);
      return;
    }

    if (!matches.length) {
      const error = new Error('No public address matches the requested IP family');
      error.code = 'ENOTFOUND';
      callback(error);
      return;
    }

    callback(null, matches[0].address, matches[0].family);
  };
}

module.exports = { createPinnedLookup, isPublicAddress, resolvePublicAddresses };