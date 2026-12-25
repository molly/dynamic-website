import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

// HTTP agents that only connect to public addresses. Webmentions make the server fetch URLs that
// strangers send it, which mustn't reach this machine or its private network. The check is on the
// address actually being connected to, so it also covers redirects and hostnames that resolve to
// private addresses.

export const BLOCKED_ADDRESS = 'EBLOCKEDADDRESS';

const nonPublicIPv4 = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], // This host
  ['10.0.0.0', 8], // Private
  ['100.64.0.0', 10], // Carrier-grade NAT
  ['127.0.0.0', 8], // Loopback
  ['169.254.0.0', 16], // Link-local, including cloud metadata services
  ['172.16.0.0', 12], // Private
  ['192.0.0.0', 24], // Protocol assignments
  ['192.0.2.0', 24], // Documentation
  ['192.88.99.0', 24], // 6to4 relays
  ['192.168.0.0', 16], // Private
  ['198.18.0.0', 15], // Benchmarking
  ['198.51.100.0', 24], // Documentation
  ['203.0.113.0', 24], // Documentation
  ['224.0.0.0', 4], // Multicast
  ['240.0.0.0', 4], // Reserved, and broadcast
]) {
  nonPublicIPv4.addSubnet(address, prefix, 'ipv4');
}

// Public IPv6 addresses are all in one block, so anything outside it (loopback, link-local,
// private, IPv4-mapped) is refused, as are the ranges within it that aren't public or that
// tunnel to an IPv4 address.
const globalIPv6 = new net.BlockList();
globalIPv6.addSubnet('2000::', 3, 'ipv6');
const nonPublicIPv6 = new net.BlockList();
nonPublicIPv6.addSubnet('2001::', 23, 'ipv6'); // Protocol assignments, including Teredo
nonPublicIPv6.addSubnet('2001:db8::', 32, 'ipv6'); // Documentation
nonPublicIPv6.addSubnet('2002::', 16, 'ipv6'); // 6to4
nonPublicIPv6.addSubnet('3fff::', 20, 'ipv6'); // Documentation

/**
 * Whether an IP address is on the public internet.
 * @param {string} address
 * @returns {boolean}
 */
export const isPublicAddress = (address) => {
  switch (net.isIP(address)) {
    case 4:
      return !nonPublicIPv4.check(address, 'ipv4');
    case 6:
      return (
        globalIPv6.check(address, 'ipv6') &&
        !nonPublicIPv6.check(address, 'ipv6')
      );
    default:
      return false;
  }
};

const blockedError = (host) =>
  Object.assign(new Error(`Refusing to connect to non-public host ${host}`), {
    code: BLOCKED_ADDRESS,
  });

// dns.lookup, but an error if any of the addresses found isn't public
const publicLookup = (hostname, options, callback) => {
  dns.lookup(hostname, options, (err, result, family) => {
    if (err) {
      callback(err);
      return;
    }
    const addresses = Array.isArray(result)
      ? result.map(({ address }) => address)
      : [result];
    if (addresses.every(isPublicAddress)) {
      callback(null, result, family);
    } else {
      callback(blockedError(hostname));
    }
  });
};

const publicOnly = (Agent) =>
  class extends Agent {
    createConnection(options, callback) {
      // There's no lookup when the host is already an IP address
      if (net.isIP(options.host) && !isPublicAddress(options.host)) {
        process.nextTick(callback, blockedError(options.host));
        return undefined;
      }
      return super.createConnection(
        { ...options, lookup: publicLookup },
        callback,
      );
    }
  };

export const publicHttpAgent = new (publicOnly(http.Agent))();
export const publicHttpsAgent = new (publicOnly(https.Agent))();
