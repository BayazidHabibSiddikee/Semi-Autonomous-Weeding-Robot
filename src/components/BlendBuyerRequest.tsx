import { blendRequest, CROPS, type FarmCareer } from '../game/sharedFarm';
import { useFarmText } from '../i18n/farmText';
import tomato from '../assets/flora-tomato.webp';
import beans from '../assets/flora-beans.webp';
import rice from '../assets/flora-rice.webp';

export default function BlendBuyerRequest({career,children}: {career:FarmCareer;children?:React.ReactNode}) {
  const ft=useFarmText(), request=blendRequest(career);
  if(!request) return null;
  return <section className="flex flex-wrap items-center gap-2 rounded-xl border border-[#a9bd83] bg-[#dce8bc] p-3 text-[#203829]">
    <img src={[tomato,beans,rice][request.crop]} alt="" className="h-14 w-14 object-contain"/>
    <div className="min-w-0 flex-1"><h3 className="font-black">{ft('Today’s product buyer')} · +{request.bonus}%</h3>
      <p className="text-sm">{ft(CROPS[request.crop])} · {ft(request.pack==='branded'?'Branded jar':'Standard jar')}</p>
      <p className="text-xs">{ft('Deliver one blend containing this crop in the requested jar.')}</p></div>
    {children}
  </section>;
}
