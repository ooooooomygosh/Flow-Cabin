// Made-up words in the services' real formats. The two hex blocks were encrypted with a separate implementation of the cipher.
export const LYRIC = "[ti:纸船]\n[ar:南屏]\n[offset:0]\n[1000,1600]折(1000,300)一(1300,200)只(1500,300)船(1800,800)\n[3200,1500]放(3200,250)&(3450,250)它(3700,250)走(3950,750)\n[5200,1200]Slow(5200,600) (5800,0)water(5800,600)";
export const QRC_HEX =
  'E61D5F1DD6AE59650BA731293E3156267B306510AE8C2AAC1A36B4670C2ADED2396346DC1325F01FE8B042E1B0770C5A4C0AF6154DED6DA877875B50D56D6896F7FED0C2EF5F' +
  'D5BB0631C09C421F261F9775314D173FDC74E46547D0C53ED9B280D0B8A9C091B06EDF5DFDA0FD032702450D42340D2B88E5A9BAD41AA68D9FA8812DBC2C50EF4340C7055794' +
  '6D4D1949E132F301AA722152AB76370A93EE4925118B04E20CFDDACA27F989137D0E25B435C3A750E63305FAABE0FA00EF25AB9B3E115809682919326CEF3648B2D61AF3268B' +
  '5A4F3320CEAE1468956DB36120A3B3082C7A2B03225E41CDACAFDFFF455311B721A9C49ED9DE5EBD4CAEA59366B2465252345FB7653F0143FB3B50C09590C12C8116D4CE6A6E' +
  'BF4FAB662FC9E195B9366CC6919241AAE8711ECBBB2BA98F';
export const TRANS_HEX = '32DABB4C5E9846FA67FED83F31445B9B9FDA0DEBE034645EEDE2C9256A596AAC1D68F8C962486BA1435C5542BBDA0416E54A96B7DD5CB4A3F4FA64B833C76ED9';

/** One song row as QQ's album and search answers carry it. */
export const qqSong = (mid: string, title: string, more: Record<string, unknown> = {}) => ({
  id: 97001, type: 0, mid, name: title, title, singer: [{ id: 1, mid: '000aaaaaaaaaa1', name: '南屏', title: '南屏' }],
  album: { id: 8220, mid: '000albumalbum1', name: '纸船', title: '纸船', time_public: '2021-05-06', pmid: '000albumalbum1_3' },
  interval: 200, index_cd: 0, index_album: 1, time_public: '2021-05-06',
  file: { media_mid: '003mediamedia1', size_128mp3: 1, size_try: 960887, try_begin: 84346, try_end: 142843 },
  pay: { pay_play: 1 }, action: { switch: 1 }, volume: { gain: -7.6034, peak: 0.94612, lra: 3.7 }, vs: ['064previewprev', '', ''], ...more,
});
/** One song row as NetEase's album answer carries it. */
export const neteaseSong = (id: number, name: string, more: Record<string, unknown> = {}) => ({
  id, name, ar: [{ id: 7, name: '南屏' }, { id: 8, name: '林间' }], al: { id: 501, name: '纸船', picUrl: 'http://p3.music.126.net/abc==/137.jpg' },
  dt: 200146, no: 1, cd: '01', fee: 8, st: 0, privilege: { id, fee: 8, st: 0, pl: 320000 }, ...more,
});
export const json = (value: unknown, init?: ResponseInit) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' }, ...init });
