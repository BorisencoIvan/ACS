const sizeFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })

export function formatFileSize(bytes) {
  if (bytes >= 1024 * 1024) return sizeFormatter.format(bytes / (1024 * 1024)) + ' МБ'
  if (bytes >= 1024) return sizeFormatter.format(bytes / 1024) + ' КБ'
  return bytes + ' Б'
}
