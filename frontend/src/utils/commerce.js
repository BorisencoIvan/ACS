export const buildSlots = [
  { id: 'cpu', label: 'Процессор' },
  { id: 'motherboard', label: 'Материнская плата' },
  { id: 'ram', label: 'Оперативная память' },
  { id: 'gpu', label: 'Видеокарта' },
  { id: 'ssd', label: 'Накопитель' },
  { id: 'psu', label: 'Блок питания' },
]

export const orderStatuses = {
  NEW: 'Новый',
  IN_PROGRESS: 'В обработке',
  COMPLETED: 'Выполнен',
  CANCELLED: 'Отменён',
}

export function totalPrice(lines) {
  const cents = lines.reduce((sum, { unitPrice, quantity }) => sum + Math.round(unitPrice * 100) * quantity, 0)
  return cents / 100
}

export function describeBuild(selection, products) {
  const picked = {}
  const issues = []
  for (const slot of buildSlots) {
    const id = selection[slot.id]
    if (!id) continue
    const product = products.get(id)
    if (product?.category !== slot.id) {
      issues.push(slot.label + ' больше недоступен для этого раздела.')
      continue
    }
    picked[slot.id] = product
    if (product.stock < 1) issues.push('«' + product.name + '» сейчас нет в наличии.')
  }

  compareFields(picked.cpu, 'socket', picked.motherboard, 'socket',
    'Укажите сокет процессора и материнской платы в каталоге.',
    (cpu, board) => 'Сокеты не совпадают. У процессора ' + cpu + ', у материнской платы ' + board + '.', issues)
  compareFields(picked.ram, 'memoryType', picked.motherboard, 'memoryType',
    'Укажите тип памяти комплекта и материнской платы в каталоге.',
    (ram, board) => 'Выбрана память ' + ram + '. Материнская плата поддерживает ' + board + '.', issues)

  if (picked.gpu && picked.psu) {
    const required = picked.gpu.compatibility?.recommendedPsuWatts
    const available = picked.psu.compatibility?.psuWatts
    if (!required || !available) {
      issues.push('Для проверки питания нужна мощность блока и рекомендация для видеокарты.')
    } else if (available < required) {
      issues.push('У блока питания ' + available + ' Вт. Для видеокарты рекомендовано от ' + required + ' Вт.')
    }
  }

  const components = Object.values(picked)
  return {
    picked,
    issues,
    components,
    ready: components.length === buildSlots.length && issues.length === 0,
    total: totalPrice(components.map((item) => ({ unitPrice: item.price, quantity: 1 }))),
  }
}

function compareFields(left, leftField, right, rightField, missing, mismatch, issues) {
  if (!left || !right) return
  const first = left.compatibility?.[leftField]
  const second = right.compatibility?.[rightField]
  if (!first || !second) issues.push(missing)
  else if (first !== second) issues.push(mismatch(first, second))
}

export function signInLink(page) {
  return '#login?return=' + page
}
