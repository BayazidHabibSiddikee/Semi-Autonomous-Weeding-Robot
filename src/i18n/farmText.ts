import type { PlayerLanguage } from './playerText';
import { usePlayerLanguage } from './PlayerLanguage';

const bn:Record<string,string>={
  'Add a part (optional)':'যন্ত্রাংশ যোগ করুন (ঐচ্ছিক)','Added':'যোগ করা হয়েছে',
  'Change finish':'রং বদলান','coins':'কয়েন','Move':'সরান','Place':'স্থাপন করুন',
  'Farm':'খামার','Build':'তৈরি করুন','Market':'বাজার','Rovers':'রোভার','Menu':'মেনু',
  'Close':'বন্ধ করুন','Farm guide':'খামারের নির্দেশিকা','Show me':'দেখান',
  'Plant your first crop':'প্রথম ফসল লাগান','Water the crop':'ফসলে পানি দিন',
  'Advance the day':'পরের দিন শুরু করুন','Harvest the crop':'ফসল সংগ্রহ করুন',
  'Sell your crops':'ফসল বিক্রি করুন','Expand your farm':'খামার বাড়ান',
  'Open Robot studio':'রোবট স্টুডিও খুলুন','Test and deploy a rover':'রোভার পরীক্ষা ও মোতায়েন করুন',
  'Advance until crops ripen':'ফসল পাকতে দিন',
  'Level up to expand':'খামার বাড়াতে স্তর উন্নত করুন','Open studio':'স্টুডিও খুলুন','Continue':'এগিয়ে যান',
  'Water crop':'ফসলে পানি দিন','Advance day':'পরের দিন শুরু করুন','Harvest':'সংগ্রহ করুন',
  'Sell crops':'ফসল বিক্রি করুন','Level up':'স্তর উন্নত করুন','Farm market':'খামারের বাজার',
  'Farm work':'খামারের কাজ','Farm options':'খামারের বিকল্প','Choose seeds':'বীজ বেছে নিন',
  'Seeds':'বীজ','Plot':'জমির খণ্ড','Empty':'খালি','Planted':'লাগানো','Watered':'পানি দেওয়া হয়েছে',
  'Ripe':'পাকা','Locked':'বন্ধ','Tomato':'টমেটো','Beans':'শিম','Rice':'ধান',
  'Farm buildings':'খামারের ভবন','Customize building':'ভবন সাজান','Customize':'সাজান',
  'New building':'নতুন ভবন','My designs':'আমার নকশা','Build another':'আরেকটি তৈরি করুন',
  'Irrigation station':'সেচকেন্দ্র','Harvest shed':'ফসল সংগ্রহশালা','Grain silo':'শস্যভাণ্ডার',
  'Produce workshop':'উৎপাদন কর্মশালা','Ready':'প্রস্তুত','Move or rotate':'সরান বা ঘোরান',
  'Rotate':'ঘোরান','Cancel':'বাতিল','Apply changes':'পরিবর্তন প্রয়োগ করুন','Cancel changes':'পরিবর্তন বাতিল',
  'Fine position':'অবস্থান ঠিক করুন','Save design':'নকশা সংরক্ষণ',
  'Crops':'ফসল','Products':'পণ্য','Make':'তৈরি করুন','Finished products':'তৈরি পণ্য',
  'Make a product':'পণ্য তৈরি করুন','Make products':'পণ্য তৈরি করুন','Choose a starting mix':'মিশ্রণ বেছে নিন',
  'Mix your product':'আপনার পণ্য মেশান','Product name':'পণ্যের নাম','Create a custom mix':'নিজের মিশ্রণ তৈরি করুন',
  'Save recipe':'রেসিপি সংরক্ষণ','Back to mixes':'মিশ্রণে ফিরুন','Recipes':'রেসিপি',
  'Finished batches':'তৈরি ব্যাচ','Make another product':'আরেকটি পণ্য তৈরি করুন',
  'Robot farm':'রোবট খামার','Design a rover':'রোভার নকশা করুন','Rover behavior':'রোভারের কাজ',
  'Program rover':'রোভার প্রোগ্রাম করুন','Deploy to farm':'খামারে পাঠান','Choose a job':'কাজ বেছে নিন',
  'Daily work':'দৈনিক কাজ','Manual dispatch':'নিজে পাঠান','Farm path':'খামারের পথ',
  'Farm office':'খামার অফিস','Learning library':'শেখার লাইব্রেরি',
  'Open 3D farm':'থ্রিডি খামার খুলুন','Robot studio':'রোবট স্টুডিও','Crop market':'ফসলের বাজার',
  'Construction finished.':'নির্মাণ শেষ হয়েছে।',
  'Crop planted.':'ফসল লাগানো হয়েছে।','Watered.':'পানি দেওয়া হয়েছে।',
  'Harvest stored.':'ফসল মজুত হয়েছে।','Farm expanded.':'খামার বাড়ানো হয়েছে।',
  'Farm menu':'খামারের মেনু','Finish':'রং','Parts':'যন্ত্রাংশ','Solar panel':'সোলার প্যানেল',
  'Water tank':'পানির ট্যাংক','Conveyor':'কনভেয়র','Sorter':'বাছাই যন্ত্র','Drying fan':'শুকানোর পাখা',
  'Reduce daily upkeep.':'দৈনিক খরচ কমায়।','Add a crate to each harvest.':'প্রতি সংগ্রহে একটি বাক্স যোগ করে।',
  'Add 3% to crop sales.':'ফসল বিক্রির আয় ৩% বাড়ায়।',
  'Select an empty plot and plant seeds.':'খালি জমি বেছে বীজ লাগান।',
  'Tap a planted plot to water it.':'লাগানো জমিতে চাপ দিয়ে পানি দিন।',
  'Advance the day to grow watered crops.':'পানি দেওয়া ফসল বাড়াতে দিন এগিয়ে নিন।',
  'Tap a ripe plot to collect its crops.':'পাকা জমিতে চাপ দিয়ে ফসল সংগ্রহ করুন।',
  'Sell stored crates to earn coins.':'মজুত বাক্স বিক্রি করে কয়েন পান।',
  'Use your coins to open the next plot.':'কয়েন দিয়ে পরের জমি খুলুন।',
  'Design a rover from a frame, wheels, sensor and tool.':'ফ্রেম, চাকা, সেন্সর ও যন্ত্র দিয়ে রোভার বানান।',
  'Set its behavior, run the lightweight check or 3D drive test, then deploy it.':'কাজ ঠিক করুন, পরীক্ষা করে খামারে পাঠান।',
  'Select all':'সব বেছে নিন','Clear':'মুছুন',
  'Combine at least two crops. You can change quantities and name the product.':'অন্তত দুটি ফসল মেশান। পরিমাণ ও পণ্যের নাম বদলাতে পারেন।',
  'Harvest two different crops to make a batch.':'ব্যাচ বানাতে দুটি ভিন্ন ফসল সংগ্রহ করুন।',
  'Add crops to fill the jar.':'পাত্র ভরতে ফসল যোগ করুন।',
  'Choose 2–6 crates across at least two crops.':'অন্তত দুটি ফসল থেকে ২–৬ বাক্স বেছে নিন।',
  'Harvest more unreserved crops for this mix.':'এই মিশ্রণের জন্য আরও ফসল সংগ্রহ করুন।',
  'Not enough coins for processing.':'প্রক্রিয়াকরণের জন্য যথেষ্ট কয়েন নেই।',
  'Sell a batch to free storage.':'জায়গা খালি করতে একটি ব্যাচ বিক্রি করুন।',
  'Save this mix':'এই মিশ্রণ সংরক্ষণ করুন','Make batch':'ব্যাচ তৈরি করুন',
  'Make product':'পণ্য তৈরি করুন',
  'Your finished batches will appear here.':'তৈরি ব্যাচ এখানে দেখা যাবে।',
  'Saved recipes':'সংরক্ষিত রেসিপি','Use recipe':'রেসিপি ব্যবহার করুন','Remove':'সরান',
  'coins / crate':'কয়েন / বাক্স','available':'মজুত','Tomorrow':'আগামীকাল',
  'Gross':'মোট','Tax':'কর','Debt repayment':'ঋণ পরিশোধ','Processing fee':'প্রক্রিয়াকরণ খরচ',
  'Sale value':'বিক্রয় মূল্য','Buyer bonus':'ক্রেতার বোনাস','Select':'বেছে নিন',
  'Today’s buyers favor':'আজ ক্রেতাদের পছন্দ','up to 12% extra on base value':'মূল্যের ওপর সর্বোচ্চ ১২% বেশি',
  'of base value':'মূল্যের ওপর','when sold':'বিক্রি করলে',
  'Deployed':'খামারে আছে','Checked':'পরীক্ষিত','Draft':'খসড়া','Edit draft':'খসড়া সম্পাদনা',
  'Copy design':'নকশা কপি করুন','Remove design':'নকশা সরান','Confirm removal':'সরানো নিশ্চিত করুন',
  'Review removal':'সরানোর তথ্য দেখুন','Design library is full. Remove an unused design to make room.':'নকশার তালিকা পূর্ণ। অব্যবহৃত নকশা সরিয়ে জায়গা করুন।',
};

export function farmText(language:PlayerLanguage,text:string):string {
  if(language==='en') return text;
  if(bn[text]) return bn[text];
  let m:RegExpMatchArray|null;
  if((m=text.match(/^Plant (Tomato|Beans|Rice) · (\d+) coins$/))) return `${bn[m[1]]} লাগান · ${m[2]} কয়েন`;
  if((m=text.match(/^Plant (Tomato|Beans|Rice) (\d+) plots(?: · (\d+) coins)?$/)))
    return `${m[2]} খণ্ডে ${bn[m[1]]} লাগান${m[3]?` · ${m[3]} কয়েন`:''}`;
  if((m=text.match(/^(Water|Harvest) (\d+) plots$/))) return `${m[2]} খণ্ডে ${m[1]==='Water'?'পানি দিন':'ফসল সংগ্রহ করুন'}`;
  if((m=text.match(/^Sell (\d+) crates · \+(\d+) coins$/))) return `${m[1]} বাক্স বিক্রি · +${m[2]} কয়েন`;
  if((m=text.match(/^Level up · (\d+)$/))) return `স্তর উন্নত করুন · ${m[1]}`;
  if((m=text.match(/^Expand · (\d+) coins$/))) return `খামার বাড়ান · ${m[1]} কয়েন`;
  if((m=text.match(/^Plot (\d+) · (.+)$/))) return `জমির খণ্ড ${m[1]} · ${bn[m[2]]??m[2]}`;
  if((m=text.match(/^Level (\d+) · Day (\d+)$/))) return `স্তর ${m[1]} · দিন ${m[2]}`;
  if((m=text.match(/^(\d+) coins$/))) return `${m[1]} কয়েন`;
  if((m=text.match(/^Farm guide · (\d+)\/(\d+)$/))) return `খামারের নির্দেশিকা · ${m[1]}/${m[2]}`;
  if((m=text.match(/^(Add|Remove)(?: \+?(\d+))?$/))) return `${m[1]==='Add'?'যোগ করুন':'সরান'}${m[2]?` · ${m[2]}`:''}`;
  if((m=text.match(/^Level (\d+)$/))) return `স্তর ${m[1]}`;
  if((m=text.match(/^Products · (\d+)$/))) return `পণ্য · ${m[1]}`;
  if((m=text.match(/^Make batch · (\d+) coins$/))) return `ব্যাচ তৈরি · ${m[1]} কয়েন`;
  if((m=text.match(/^Sell · \+(\d+) coins$/))) return `বিক্রি · +${m[1]} কয়েন`;
  if((m=text.match(/^Sell · (\d+) coins$/))) return `বিক্রি · ${m[1]} কয়েন`;
  if((m=text.match(/^Receive (\d+) coins$/))) return `পাবেন ${m[1]} কয়েন`;
  if((m=text.match(/^Refund · (\d+) coins$/))) return `ফেরত · ${m[1]} কয়েন`;
  if((m=text.match(/^Sell selected · (\d+) crates$/))) return `${m[1]} বাক্স বিক্রি করুন`;
  return text;
}

export function useFarmText() {
  const {language}=usePlayerLanguage();
  return (text:string)=>farmText(language,text);
}
