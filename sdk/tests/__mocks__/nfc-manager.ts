export enum NfcTech {
  IsoDep = 'IsoDep',
  Ndef = 'Ndef',
}

const NfcManager = {
  start: async () => undefined,
  requestTechnology: async () => undefined,
  cancelTechnologyRequest: async () => undefined,
  isoDepHandlerTransceive: async () => [0x90, 0x00],
};

export default NfcManager;
