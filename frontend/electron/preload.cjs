const { contextBridge, ipcRenderer } = require('electron')

function argument(name) {
  const prefix = '--acs-' + name + '='
  return process.argv.find((item) => item.startsWith(prefix)).slice(prefix.length)
}

contextBridge.exposeInMainWorld('acsDesktop', {
  origin: argument('origin'),
  localOrigin: argument('local'),
  connect: (mode, address) => ipcRenderer.invoke('acs:connect', mode, address),
  reset: () => ipcRenderer.invoke('acs:connect', 'local', '', true),
})
