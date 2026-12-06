import { Bonjour } from "bonjour-service";
import { hostname, networkInterfaces } from "node:os";
import { BlockList, isIP } from "node:net";
import { activeDeviceSockets, connectToPeer } from "./NetworkManager.js";

function preferLocalAddresses(addresses:string[]):string[] {
  const subnets=new BlockList();
  try {
    for(const iface of Object.values(networkInterfaces()).flat()){
      if(iface?.family!=="IPv4" || iface.internal || !iface.cidr)continue;
      const [address,bits]=iface.cidr.split("/");
      subnets.addSubnet(address,Number(bits),"ipv4");
    }
  }catch{}
  const allowed=addresses.filter(ip=>isIP(ip)===4 || (isIP(ip)===6 && !ip.toLowerCase().startsWith("fe80:")));
  const rank=(ip:string)=>isIP(ip)===4 ? subnets.check(ip,"ipv4") ? 0 : 1 : 2;
  return [...new Set(allowed)].sort((a,b)=>rank(a)-rank(b));
}

const serviceTypes = ["snapi-sync", "Mes_Across_local"];
const nearby = new Map<string, Map<string, { deviceId: string; hostname: string; username?: string; ip: string; addresses: string[]; port: number }>>();
let refreshDiscovery: (() => void) | undefined;

export function listNearbyDevices() {
  return Array.from(nearby.values(), entries => entries.values().next().value!);
}

export function searchForDevices() {
  refreshDiscovery?.();
}

export function Discovery(myDeviceId: string, port: number, username?: string) {
  const bonjour = new Bonjour();
  const browsers = serviceTypes.map(type => {
    bonjour.publish({ name: "Node-" + myDeviceId, type, port, txt: { deviceId: myDeviceId, hostname: hostname(), ...(username ? { username } : {}) } });
    const browser = bonjour.find({ type });
    browser.on("up", service => {
      const deviceId = service.txt?.deviceId;
      if (typeof deviceId !== "string" || !/^[0-9a-f-]{36}$/i.test(deviceId) || deviceId === myDeviceId) return;
      const addresses=preferLocalAddresses(service.addresses ?? []);
      const ip=addresses[0];
      if (!ip) return;
      const entries = nearby.get(deviceId) ?? new Map();
      entries.set(type, { deviceId, hostname: String(service.txt?.hostname || service.name), username: typeof service.txt?.username === "string" && /^[a-z0-9_-]{1,32}$/.test(service.txt.username) ? service.txt.username : undefined, ip, addresses, port: service.port });
      nearby.set(deviceId, entries);
    });
    browser.on("down", service => {
      const id = service.txt?.deviceId;
      if (typeof id !== "string") return;
      const entries = nearby.get(id);
      entries?.delete(type);
      if (!entries?.size) nearby.delete(id);
    });
    return browser;
  });
  const connecting = new Set<string>();
  const retry = () => {
    for (const device of listNearbyDevices()) {
      const id = device.deviceId;
      if (myDeviceId >= id || activeDeviceSockets.has(id) || connecting.has(id)) continue;
      connecting.add(id);
      void (async()=>{
        for(const address of preferLocalAddresses(device.addresses)){
          if(activeDeviceSockets.has(id))break;
          try {await connectToPeer(address,device.port);break} catch {}
        }
      })().finally(()=>connecting.delete(id));
    }
  };
  const timer = setInterval(() => refreshDiscovery?.(), 5000);
  refreshDiscovery = () => {
    for (const browser of browsers) browser.update();
    retry();
  };
  return () => {
    clearInterval(timer);
    refreshDiscovery = undefined;
    nearby.clear();
    for (const browser of browsers) browser.stop();
    bonjour.destroy();
  };
}
