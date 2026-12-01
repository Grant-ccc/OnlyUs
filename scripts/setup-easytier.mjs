// Portable EasyTier lives on D:. Credentials stay in the ignored project directory.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const directory = resolve(root, '.local/easytier');
const peers = process.argv.slice(2).map((value) => {
  const url = new URL(value);
  if (!['tcp:', 'udp:', 'ws:', 'wss:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Use a shared node URL without credentials');
  return url.toString();
});
await mkdir(directory, { recursive: true });
let network;
try {
  network = JSON.parse(await readFile(resolve(directory, 'network.json'), 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (!network) {
  const prefix = '10.126.231.';
  if (
    Object.values(networkInterfaces())
      .flat()
      .some((v) => v?.address.startsWith(prefix))
  )
    throw new Error('The chosen EasyTier subnet is already in use; select another subnet first');
  if (!peers.length) throw new Error('Provide at least one verified shared node URL');
  network = {
    host: `${prefix}1`,
    phoneHost: `${prefix}2`,
    instanceId: randomUUID(),
    phoneInstanceId: randomUUID(),
    name: `bys-${randomBytes(12).toString('hex')}`,
    secret: randomBytes(32).toString('base64url'),
    peers,
  };
} else if (peers.length) network.peers = peers;
await writeFile(resolve(directory, 'network.json'), JSON.stringify(network, null, 2), {
  mode: 0o600,
});
const quote = JSON.stringify;
function config(phone) {
  return [
    `instance_id = ${quote(phone ? network.phoneInstanceId : network.instanceId)}`,
    `instance_name = ${quote(phone ? 'ByYourSide-Phone' : 'ByYourSide-PC')}`,
    `hostname = ${quote(phone ? 'bys-phone' : 'bys-pc')}`,
    `ipv4 = ${quote(`${phone ? network.phoneHost : network.host}/24`)}`,
    'dhcp = false',
    'listeners = []',
    ...(phone
      ? []
      : ['rpc_portal = "127.0.0.1:15888"', 'tcp_whitelist = ["17404"]', 'udp_whitelist = ["0"]']),
    '[network_identity]',
    `network_name = ${quote(network.name)}`,
    `network_secret = ${quote(network.secret)}`,
    ...network.peers.flatMap((peer) => ['[[peer]]', `uri = ${quote(peer)}`]),
    '[flags]',
    `no_tun = ${!phone}`,
    'private_mode = true',
    'relay_network_whitelist = ""',
    'disable_upnp = true',
    'enable_exit_node = false',
    'accept_dns = false',
    '',
  ].join('\n');
}
await writeFile(resolve(directory, 'pc.toml'), config(false), { mode: 0o600 });
await writeFile(resolve(directory, 'phone.toml'), config(true), { mode: 0o600 });
await writeFile(
  resolve(directory, '手机组网说明.txt'),
  [
    '这是私人配置，不要发到聊天或 GitHub。',
    '手机安装官方 EasyTier 后，选择本地模式，无需注册／登录。',
    '新建网络，或使用配置编辑器导入 phone.toml。手动填写时：',
    `网络名称：${network.name}`,
    `网络密钥：${network.secret}`,
    `虚拟 IPv4：${network.phoneHost}/24（关闭 DHCP）`,
    `初始节点：${network.peers.join('；')}`,
    '保存并启动，允许 Android VPN 连接；保持加密开启，不设置出口节点／子网代理。',
    '出现 bys-pc 后，在“在你身边→设置→连接我的电脑”导入同目录的手机连接配置.txt。',
    '先读取真实记录，再关闭 Wi-Fi 用流量测试；电脑必须开机联网，不能休眠。',
  ].join('\r\n'),
  { mode: 0o600 },
);
console.log(
  'EasyTier private configuration prepared in .local/easytier (credentials not printed).',
);
