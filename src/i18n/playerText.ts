export type PlayerLanguage='en'|'bn';
const text={
  language:['Language','ভাষা'], game:['Farm World','কৃষিজগৎ'], studio:['Robot Studio','রোবট স্টুডিও'],
  models:['Model Lab','মডেল ল্যাব'], control:['Control Center','নিয়ন্ত্রণ কেন্দ্র'], navigation:['Engineering Lab','প্রকৌশল ল্যাব'],
  vision:['Vision Lab','ভিশন ল্যাব'], learn:['Learn','শিখুন'], field:['Field Lab','মাঠের ল্যাব'], verified:['Verified Field','যাচাইকৃত মাঠ'],
  planner:['Crop planner','ফসল পরিকল্পনা'], plot:['Plot','জমির খণ্ড'], crop:['Crop','ফসল'],
  careIntro:['Plant a seed, water each simulated growing day, then complete the field harvest.','একটি বীজ বুনুন, প্রতি সিমুলেটেড দিনে পানি দিন, তারপর মাঠে ফসল সংগ্রহ করুন।'],
  seeds:['Seeds','বীজ'], water:['Water','পানি'], ready:['Ready to harvest','সংগ্রহের জন্য প্রস্তুত'], growth:['Growth','বৃদ্ধি'],
  wateringSteps:['watering steps','বার পানি দেওয়া হয়েছে'], waterDay:['Water this day (L)','আজ পানি দিন (লিটার)'],
  extraWater:['Extra water gives no extra growth.','বেশি পানি দিলে বাড়তি বৃদ্ধি হয় না।'],
  target:['Target','লক্ষ্য'], waterAdvance:['Water and advance day','পানি দিন ও দিন এগিয়ে নিন'], clear:['Clear crop','ফসল সরান'],
  confirmClear:['Clear this crop? Its seed and water will not be returned.','এই ফসল সরাবেন? বীজ ও পানি ফেরত পাওয়া যাবে না।'],
  harvestReady:['Complete the field harvest to add a crate to market storage.','বাজারের মজুতে একটি বাক্স যোগ করতে মাঠে ফসল সংগ্রহ শেষ করুন।'],
  useCrop:['Use planted crop in field','মাঠে লাগানো ফসল নির্বাচন করুন'], plant:['Plant','বুনুন'], oneSeed:['1 seed','১টি বীজ'],
  rescue:['Recover starter supplies','শুরুর উপকরণ নিন'], planted:['Crop planted. Water it to advance growth.','ফসল লাগানো হয়েছে। বৃদ্ধির জন্য পানি দিন।'],
  watered:['Growing day advanced.','বৃদ্ধির দিন এগিয়েছে।'], cleared:['Plot cleared.','জমির খণ্ড খালি হয়েছে।'],
  recovered:['Starter supplies restored.','শুরুর উপকরণ পাওয়া গেছে।'], failed:['Crop care failed.','ফসলের কাজ সম্পন্ন হয়নি।'],
  check:['Knowledge check','জ্ঞান যাচাই'], completed:['Completed','সম্পন্ন'], checkAnswer:['Check answer','উত্তর যাচাই করুন'],
  saving:['Saving…','সংরক্ষণ হচ্ছে…'], retry:['Retry freely. No ad is required.','যতবার চান চেষ্টা করুন। বিজ্ঞাপন দেখতে হবে না।'],
  incorrect:['That answer is incorrect. Try again.','উত্তরটি সঠিক নয়। আবার চেষ্টা করুন।'],
  saveFailed:['Could not save. Try again.','সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'],
  guide:['Getting started','শুরু করার নির্দেশিকা'], guide1:['Open Crop planner and plant a tomato seed.','ফসল পরিকল্পনা খুলে টমেটোর বীজ বুনুন।'],
  guide2:['Water the crop until it is ready, then complete the field harvest.','ফসল প্রস্তুত হওয়া পর্যন্ত পানি দিন, তারপর মাঠে সংগ্রহ করুন।'],
  guide3:['Sell the crate in Market & Contracts. Open career stages to see your next level and knowledge check.','বাজার ও চুক্তিতে ফসল বিক্রি করুন। পরের স্তর ও জ্ঞান যাচাই দেখতে ক্যারিয়ার ধাপ খুলুন।'],
  market:['Open Market & Contracts','বাজার ও চুক্তি খুলুন'], career:['Open career stages','ক্যারিয়ার ধাপ খুলুন']
} as const;
export type PlayerTextKey=keyof typeof text;
export function playerText(language:PlayerLanguage,key:PlayerTextKey):string { return text[key][language==='bn' ? 1 : 0]; }
export const cropNamesBn:Record<string,string>={tomato:'টমেটো',chili:'মরিচ',flower:'ফুল',eggplant:'বেগুন',cabbage:'বাঁধাকপি',corn:'ভুট্টা',strawberry:'স্ট্রবেরি',lettuce:'লেটুস'};
export const plotNamesBn:Record<string,string>={north:'উত্তর',northeast:'উত্তর-পূর্ব',east:'পূর্ব',southeast:'দক্ষিণ-পূর্ব',south:'দক্ষিণ',southwest:'দক্ষিণ-পশ্চিম',west:'পশ্চিম',northwest:'উত্তর-পশ্চিম',far_north:'দূর উত্তর',far_east:'দূর পূর্ব',far_south:'দূর দক্ষিণ',far_west:'দূর পশ্চিম'};
