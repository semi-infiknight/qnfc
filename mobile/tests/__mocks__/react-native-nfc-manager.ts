export enum NfcTech {
  IsoDep = 'IsoDep',
  Ndef = 'Ndef',
}
const NfcManager = {
  start: async () => undefined,
  isSupported: async () => true,
  requestTechnology: async () => undefined,
  cancelTechnologyRequest: async () => undefined,
  getTag: async () => null,
  isoDepHandlerTransceive: async () => [0x90, 0x00],
};
export default NfcManager;
