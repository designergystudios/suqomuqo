export interface RiatRosterEntry {
  slotNumber: number;
  id: string;
  name: string;
  units: number | null; // null = blank or '-' in DOCUMENT2C_22bcf7cb.pdf
  note?: string;
}

/**
 * Exact 40 container owners transcribed from DOCUMENT2C_22bcf7cb.pdf
 * ("RIAT MARKET RENT PAYMENT COLLECTIONS")
 * Note: Header row cell #1 contained "KALVIN OCHIENG".
 * Note: PDF header showed PAYBILL 2222111 (previous sheet ALOYS_OGOSA2 showed 222111)
 * and ACCOUNT: 028000037760.
 */
export const RIAT_MARKET_PAYBILL = '222111';
export const RIAT_MARKET_ACCOUNT_NO = '028000037760';

export const RIAT_MARKET_ROSTER: RiatRosterEntry[] = [
  { slotNumber: 1, id: 'owner-riat-01', name: 'KALVIN OCHIENG', units: null },
  { slotNumber: 2, id: 'owner-riat-02', name: 'DEDEPAUL OKOTH', units: 2 },
  { slotNumber: 3, id: 'owner-riat-03', name: 'CEECILIA C&J BAR', units: 2 },
  { slotNumber: 4, id: 'owner-riat-04', name: 'ROSE ACHIENG', units: 4 },
  { slotNumber: 5, id: 'owner-riat-05', name: 'ROSE OKEMWA', units: 4 },
  { slotNumber: 6, id: 'owner-riat-06', name: 'KITOTO JOHN', units: 3 },
  { slotNumber: 7, id: 'owner-riat-07', name: 'MAURICE SEDA', units: null },
  { slotNumber: 8, id: 'owner-riat-08', name: 'ANNE NDOLO', units: null },
  { slotNumber: 9, id: 'owner-riat-09', name: 'STEPHEN OKETCH', units: null },
  { slotNumber: 10, id: 'owner-riat-10', name: 'LILIAN OCHIENG', units: null },
  { slotNumber: 11, id: 'owner-riat-11', name: 'FENNY OMONDI', units: null },
  { slotNumber: 12, id: 'owner-riat-12', name: 'COSMAS ONYANGO', units: null },
  { slotNumber: 13, id: 'owner-riat-13', name: 'ASHA AHMED', units: null },
  { slotNumber: 14, id: 'owner-riat-14', name: 'ROSE OTIENO', units: null },
  { slotNumber: 15, id: 'owner-riat-15', name: 'WILKISTA OTIENO', units: 2 },
  { slotNumber: 16, id: 'owner-riat-16', name: 'AMOS ODIERO', units: null },
  { slotNumber: 17, id: 'owner-riat-17', name: 'ERIC SEEDA', units: 3 },
  { slotNumber: 18, id: 'owner-riat-18', name: 'YAMOLOKO SADE', units: null },
  { slotNumber: 19, id: 'owner-riat-19', name: 'MARLEENEE MOSES', units: null },
  { slotNumber: 20, id: 'owner-riat-20', name: 'PRSCA KABIRA', units: null },
  { slotNumber: 21, id: 'owner-riat-21', name: 'LUCY KISASU', units: null },
  { slotNumber: 22, id: 'owner-riat-22', name: 'HALIMA HASSAN', units: null },
  { slotNumber: 23, id: 'owner-riat-23', name: 'MITCHEL KENNY', units: 2 },
  { slotNumber: 24, id: 'owner-riat-24', name: 'WILLIS ODHIAMBO', units: null },
  { slotNumber: 25, id: 'owner-riat-25', name: 'LEONARD', units: null },
  { slotNumber: 26, id: 'owner-riat-26', name: 'MOSES ESTEM (SCRAPS)', units: null },
  { slotNumber: 27, id: 'owner-riat-27', name: 'FRANCIS OBURA', units: null },
  { slotNumber: 28, id: 'owner-riat-28', name: 'ELIJAH', units: 2 },
  { slotNumber: 29, id: 'owner-riat-29', name: 'MWALIMU SHOP', units: null },
  { slotNumber: 30, id: 'owner-riat-30', name: 'MABATI(NYAMOGO)', units: null },
  { slotNumber: 31, id: 'owner-riat-31', name: 'JANE AYIETA', units: 4 },
  // Preserve existing ID for Aloys Ogosa so earlier payments/edits are never lost
  { slotNumber: 32, id: 'owner-aloys-ogosa', name: 'ALOYS OGOSA', units: 4 },
  { slotNumber: 33, id: 'owner-riat-33', name: 'NITA OTIENO', units: null },
  { slotNumber: 34, id: 'owner-riat-34', name: 'BOB APOLO', units: 4 },
  { slotNumber: 35, id: 'owner-riat-35', name: 'RAJAB SALIM', units: null, note: 'Listed with "-" units in sheet' },
  { slotNumber: 36, id: 'owner-riat-36', name: 'NANCY LAYAMA', units: 5 },
  { slotNumber: 37, id: 'owner-riat-37', name: 'PAUL ADIPO', units: 3 },
  { slotNumber: 38, id: 'owner-riat-38', name: 'STEVE OMEDO', units: 5 },
  { slotNumber: 39, id: 'owner-riat-39', name: 'TONY ABEL', units: 5 },
  { slotNumber: 40, id: 'owner-riat-40', name: 'RAPHAEL MATIKO', units: 1 },
];
