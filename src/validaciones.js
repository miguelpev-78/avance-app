// Valida correos electrónicos estándar (permite vacío si el campo es opcional)
export function validarEmail(email) {
  if (!email || email.trim() === '') return { valido: true, mensaje: '' }
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
  return regex.test(email.trim())
    ? { valido: true, mensaje: '' }
    : { valido: false, mensaje: 'Ingresa un correo válido (ej. nombre@dominio.com).' }
}

// Valida estrictamente formato de Costa Rica:
// Acepta 8 dígitos (ej: 8888-8888) o con prefijo +506 / 506 + 8 dígitos.
export function validarTelefono(telefono) {
  if (!telefono || telefono.trim() === '') return { valido: true, mensaje: '' }
  const limpio = telefono.trim()
  const soloDigitos = limpio.replace(/\D/g, '')

  const esLocal = soloDigitos.length === 8
  const esConPrefijoCR = soloDigitos.length === 11 && soloDigitos.startsWith('506')

  // En Costa Rica los números válidos empiezan con 2, 4, 5, 6, 7 o 8
  const digitosLocales = esConPrefijoCR ? soloDigitos.slice(3) : soloDigitos
  const inicioValido = /^[245678]\d{7}$/.test(digitosLocales)

  if ((!esLocal && !esConPrefijoCR) || !inicioValido) {
    return {
      valido: false,
      mensaje: 'Formato de Costa Rica inválido. Usa 8 dígitos (ej. 8888-8888 o +506 8888-8888).',
    }
  }
  return { valido: true, mensaje: '' }
}

// Auto-formatea con guion mientras el usuario escribe:
// 88888888 -> 8888-8888
// +50688888888 -> +506 8888-8888
export function limpiarTelefonoInput(valor) {
  const tieneMas = valor.trim().startsWith('+')
  let digitos = valor.replace(/\D/g, '')

  // Si inicia con prefijo 506
  if (tieneMas || (digitos.startsWith('506') && digitos.length > 8)) {
    digitos = digitos.slice(0, 11)
    if (digitos.length <= 3) return `+${digitos}`
    const local = digitos.slice(3)
    if (local.length <= 4) return `+${digitos.slice(0, 3)} ${local}`
    return `+${digitos.slice(0, 3)} ${local.slice(0, 4)}-${local.slice(4)}`
  }

  // Formato local estándar de 8 dígitos: 8888-8888
  digitos = digitos.slice(0, 8)
  if (digitos.length <= 4) return digitos
  return `${digitos.slice(0, 4)}-${digitos.slice(4)}`
}