// Код плагина получает только запрос на выполнение команды.
export function runScript(source: string, button?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe')
    frame.hidden = true
    frame.setAttribute('sandbox', 'allow-scripts')
    const channel = new MessageChannel()
    const timer = window.setTimeout(() => finish(null, 'Плагин не ответил'), 5000)

    function finish(text: string | null, error?: string) {
      clearTimeout(timer)
      channel.port1.close()
      frame.remove()
      if (text === null) reject(new Error(error))
      else resolve(text)
    }

    channel.port1.onmessage = ({ data }) => {
      if (typeof data?.text === 'string' && data.text.length <= 65536) finish(data.text)
      else finish(null, 'Плагин должен вернуть строку длиной до 65536 символов')
    }
    frame.onload = () => frame.contentWindow?.postMessage({ source, button }, '*', [channel.port2])
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:"><script>
      addEventListener('message', async event => {
        const port = event.ports[0]
        const url = URL.createObjectURL(new Blob([event.data.source], {type: 'text/javascript'}))
        try {
          const plugin = await import(url)
          port.postMessage({text: await plugin.default(event.data.button)})
        } catch {
          port.postMessage({error: true})
        } finally {
          URL.revokeObjectURL(url)
        }
      }, {once: true})
    </script>`
    document.body.appendChild(frame)
  })
}

export async function readPackage(file: File) {
  const source = await file.text()
  if (/\.json$/i.test(file.name)) return JSON.parse(source)
  if (!/\.(js|mjs|ts)$/i.test(file.name)) throw new Error('Выберите JS, MJS, TS или JSON')
  const manifest = readManifest(source)
  let code = source
  if (/\.ts$/i.test(file.name)) {
    const { transform } = await import('sucrase')
    code = transform(source, { transforms: ['typescript'], production: true }).code
  }
  return { ...manifest, apiVersion: 2, code }
}

export function readManifest(source: string) {
  const header = /^\s*\/\/\s*@snapi\s+([^\r\n]+)/.exec(source)
  if (!header) throw new Error('Добавьте строку // @snapi с описанием плагина')
  return JSON.parse(header[1])
}
