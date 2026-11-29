/** Minúsculas y sin tildes, para buscar "Sevilla" escribiendo "sevilla" o "Óscar" con "oscar". */
export function normalizeText(value = '') {
    return String(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
