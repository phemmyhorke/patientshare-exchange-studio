import QRCode from 'qrcode';
export const renderQR=(canvas,url)=>QRCode.toCanvas(canvas,url,{errorCorrectionLevel:'M',width:220,margin:2,color:{dark:'#102b30',light:'#ffffff'}});
