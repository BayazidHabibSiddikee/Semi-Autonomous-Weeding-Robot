import type { PlayerLanguage } from './playerText';
import { usePlayerLanguage } from './PlayerLanguage';

const roverBn:Record<string,string>={
  'Your product':'আপনার পণ্য','Choose a product':'পণ্য বেছে নিন',
  'Customize product':'পণ্য সাজান','Name, mix and packaging':'নাম, মিশ্রণ ও মোড়ক',
  'Design history':'নকশার ইতিহাস','Undo design':'নকশার পরিবর্তন ফেরান','Redo design':'পরিবর্তন আবার করুন',
  'Farm region':'খামারের অঞ্চল','Region locks when you start farm work.':'খামারের কাজ শুরু হলে অঞ্চল স্থির হবে।','Change':'বদলান',
  'Unfinished rover':'অসমাপ্ত রোভার','Resume draft':'খসড়া চালিয়ে যান','Start fresh':'নতুন করে শুরু করুন',
  'My rover':'আমার রোভার','Draft storage is unavailable on this device.':'এই ডিভাইসে খসড়া সংরক্ষণ করা যাচ্ছে না।',
  'Career goal':'ক্যারিয়ারের লক্ষ্য','Open workshop':'কর্মশালা খুলুন',
  'Open product step':'পণ্য তৈরির ধাপে যান',
  'Arrange fittings':'যন্ত্রাংশের অবস্থান সাজান','Select two mounts to swap their fittings.':'অদলবদল করতে দুটি অবস্থান বেছে নিন।',
  'Front':'সামনে','Side':'পাশে','Empty':'খালি','Fittings swapped.':'যন্ত্রাংশ অদলবদল হয়েছে।',
  'Customize ingredients':'উপাদান সাজান','Hide ingredients':'উপাদান লুকান',
  'Options':'বিকল্প','Change building':'ভবন বদলান','Design & fittings':'নকশা ও যন্ত্রাংশ',
  'Next spot':'পরের জায়গা','Rotate':'ঘোরান','Confirm move':'সরানো নিশ্চিত করুন',
  'Fine position':'অবস্থান ঠিক করুন','Save design':'নকশা সংরক্ষণ করুন',
  'Tap or drag in the yard. The preview snaps to nearby clear spots.':'আঙিনায় চাপ দিন বা টানুন। প্রিভিউ কাছের খালি জায়গায় বসবে।',
  'Choose a clear yard spot.':'আঙিনায় খালি জায়গা বেছে নিন।',
  'Grow your farm':'খামার বড় করুন','Sell crops and reach farm level 2.':'ফসল বিক্রি করে খামারের দ্বিতীয় স্তরে যান।',
  'Open a produce workshop':'পণ্য তৈরির কর্মশালা খুলুন','Build a workshop in your yard and let construction finish.':'আঙিনায় কর্মশালা তৈরি করে নির্মাণ শেষ হতে দিন।',
  'Build your own structure':'নিজের ভবন তৈরি করুন','Design a building with at least one fitted part and place it in the yard.':'অন্তত একটি অংশ লাগিয়ে ভবন বানিয়ে আঙিনায় বসান।',
  'Sell your own product':'নিজের পণ্য বিক্রি করুন','Make a product in the workshop and sell a batch.':'কর্মশালায় পণ্য বানিয়ে একটি ব্যাচ বিক্রি করুন।',
  'Deploy your own rover':'নিজের রোভার পাঠান','Assemble a rover, drive it in the studio and deploy it to the farm.':'রোভার বানিয়ে স্টুডিওতে চালান এবং খামারে পাঠান।',
  'Career complete':'ক্যারিয়ার সম্পূর্ণ','All career rewards claimed.':'সব ক্যারিয়ার পুরস্কার নেওয়া হয়েছে।',
  'Open crop market':'ফসলের বাজার খুলুন','View buildings':'ভবন দেখুন','Build workshop':'কর্মশালা তৈরি করুন',
  'Open building yard':'ভবনের আঙিনা খুলুন','Open products':'পণ্য খুলুন','Open robot studio':'রোবট স্টুডিও খুলুন',
  'Build copy':'অনুলিপি তৈরি করুন','Expand the yard to make room for another building.':'আরেকটি ভবনের জন্য আঙিনা বাড়ান।',
  'more coins needed':'আরও কয়েন প্রয়োজন','Builders are busy.':'নির্মাণকর্মীরা ব্যস্ত।',
  'Preview':'প্রিভিউ','Build here':'এখানে তৈরি করুন','Preview a building on this spot.':'এই জায়গায় ভবনের প্রিভিউ দেখুন।',
  'Today’s product buyer':'আজকের পণ্য ক্রেতা','Deliver one blend containing this crop in the requested jar.':'এই ফসল দিয়ে চাওয়া পাত্রে একটি মিশ্র পণ্য সরবরাহ করুন।',
  'Use request mix':'ক্রেতার মিশ্রণ ব্যবহার করুন','Deliver to buyer':'ক্রেতাকে সরবরাহ করুন','Collect for buyer':'ক্রেতার জন্য সংগ্রহ করুন',
  'Find linked spot':'সংযুক্ত জায়গা খুঁজুন',
  'No clear linked spot at this rotation. Rotate or expand the yard.':'এই ঘূর্ণনে সংযুক্ত খালি জায়গা নেই। ঘোরান বা আঙিনা বাড়ান।',
  'Transfer route linked · saves 1 coin per crate in processing.':'পরিবহন পথ যুক্ত · প্রতি ঝুড়ি প্রক্রিয়ায় ১ কয়েন সাশ্রয়।',
  'Place near a grain silo to save processing coins.':'প্রক্রিয়ার খরচ কমাতে শস্যভাণ্ডারের কাছে রাখুন।',
  'Place near a produce workshop to save processing coins.':'প্রক্রিয়ার খরচ কমাতে কর্মশালার কাছে রাখুন।',
  'Transfer route savings':'পরিবহন পথে সাশ্রয়',
  'Save & program':'সংরক্ষণ করে প্রোগ্রাম করুন','Suggested for your farm':'আপনার খামারের জন্য প্রস্তাবিত',
  'New building unlocked':'নতুন ভবন খুলেছে','Design building':'ভবনের নকশা করুন','Dismiss':'বন্ধ করুন',
  'Production orders':'উৎপাদনের অর্ডার','Production started':'উৎপাদন শুরু হয়েছে','Start production':'উৎপাদন শুরু করুন',
  'Production time':'উৎপাদনের সময়','Collect products':'পণ্য সংগ্রহ করুন','Ready to collect':'সংগ্রহের জন্য প্রস্তুত',
  'Collect and sell':'সংগ্রহ করে বিক্রি করুন','Collect to storage':'গুদামে সংগ্রহ করুন','Finishes in':'শেষ হতে বাকি',
  'Collect a production order first.':'আগে একটি উৎপাদনের অর্ডার সংগ্রহ করুন।',
  'Collect the finished batches from your workshop when they are ready.':'প্রস্তুত হলে কর্মশালা থেকে পণ্য সংগ্রহ করুন।',
  'Collect and sell, or free storage before collecting.':'সংগ্রহ করে বিক্রি করুন অথবা গুদামে জায়গা খালি করুন।',
  'Building options':'ভবনের বিকল্প','Upgrade unlocks at level':'উন্নতি করা যাবে যে স্তরে','Save name':'নাম সংরক্ষণ করুন',
  'Tap an empty plot to plant. Gold labels show the seed cost.':'বীজ লাগাতে খালি জমিতে চাপ দিন। সোনালি চিহ্নে বীজের খরচ দেখানো হয়।',
  'Not enough coins for seeds. Sell crops to earn more.':'বীজের জন্য যথেষ্ট কয়েন নেই। আরও কয়েন পেতে ফসল বিক্রি করুন।',
  'Check and deploy':'পরীক্ষা করে মাঠে পাঠান','Check only':'শুধু পরীক্ষা করুন','Rover deployed':'রোভার মাঠে পাঠানো হয়েছে',
  'Functional check passed. Your rover is on the farm.':'পরীক্ষা সফল। আপনার রোভার এখন খামারে আছে।',
  'Return to farm':'খামারে ফিরুন','Skip preview':'প্রিভিউ এড়িয়ে যান',
  'Other buildings':'অন্যান্য ভবন','Design':'নকশা করুন','Use basic building':'সাধারণ ভবন ব্যবহার করুন',
  'Change the starter parts to make this building your own.':'নিজের মতো ভবন বানাতে প্রাথমিক অংশগুলো বদলান।',
  'Add parts':'অংশ যোগ করুন','Find a clear spot':'খালি জায়গা খুঁজুন',
  'Unlock at level':'যে স্তরে খুলবে','See farm progress':'খামারের অগ্রগতি দেখুন','More building options':'আরও ভবন বিকল্প',
  'Additional farm tools':'অতিরিক্ত কৃষি সরঞ্জাম','Add frame':'ফ্রেম যোগ করুন',
  'Daily dispatch runs harvest, water, then planting. Each job uses fuel.':'দৈনিক কাজে আগে ফসল কাটা, তারপর পানি দেওয়া ও বীজ লাগানো হয়। প্রতিটি কাজে জ্বালানি লাগে।',
  'Daily job priority':'দৈনিক কাজের অগ্রাধিকার','Save job priority':'কাজের অগ্রাধিকার সংরক্ষণ করুন',
  'Jobs run in this order when daily work is enabled. Each job uses fuel.':'দৈনিক কাজ চালু থাকলে এই ক্রমে কাজ হবে। প্রতিটি কাজে জ্বালানি লাগে।',
  'Update the farm rover after saving a new priority.':'নতুন অগ্রাধিকার সংরক্ষণের পর খামারের রোভার আপডেট করুন।',
  'Each extra tool needs a free frame socket. A rover can do more than one job.':'প্রতিটি অতিরিক্ত সরঞ্জামের জন্য খালি ফ্রেম লাগবে। একটি রোভার একাধিক কাজ করতে পারে।',
  'No free frame socket. Use Arrange parts to change the layout.':'খালি ফ্রেম নেই। অংশ সাজিয়ে বিন্যাস বদলান।',
  'Build again':'আবার তৈরি করুন','Reuse a building from your yard.':'আপনার আঙিনার একটি ভবনের নকশা আবার ব্যবহার করুন।','Basic building':'সাধারণ ভবন',
  'Show whole farm':'পুরো খামার দেখান','Pan map':'মানচিত্র সরান','Move building':'ভবন সরান',
  'Pan / zoom':'সরান / বড় করুন','Done panning':'সরানো শেষ',
  'Plant':'লাগান','Water':'পানি দিন',
  'Price breakdown':'মূল্যের বিস্তারিত','Sale payout per batch':'প্রতি ব্যাচ বিক্রির পর পাবেন',
  'Studio':'স্টুডিও','Create products and machines for your farm.':'খামারের জন্য পণ্য ও যন্ত্র তৈরি করুন।',
  'Mix crops and name your products.':'ফসল মিশিয়ে পণ্যের নাম দিন।','Build a workshop to make crop blends.':'মিশ্র পণ্য বানাতে কর্মশালা তৈরি করুন।',
  'Design, test and deploy rovers.':'রোভার বানান, পরীক্ষা করে খামারে পাঠান।',
  'Build a workshop to combine crops into products for sale.':'বিক্রির পণ্য বানাতে কর্মশালায় ফসল মেশান।',
  'Workshop under construction':'কর্মশালা তৈরি হচ্ছে','Place workshop':'কর্মশালা স্থাপন করুন',
  'Choose a rover job':'রোভারের কাজ বেছে নিন','Pick a tool for your rover. You can change any part before buying.':'রোভারের যন্ত্র বেছে নিন। কেনার আগে যেকোনো অংশ বদলাতে পারবেন।',
  'Water crops':'ফসলে পানি দেওয়া','Harvest crops':'ফসল সংগ্রহ','Plant seeds':'বীজ লাগানো',
  'Water nozzle':'পানির নল','Harvest claw':'ফসল তোলার নখর','Seed hopper':'বীজের পাত্র',
  'Review rover':'রোভার দেখে নিন','Review your rover':'আপনার রোভার দেখে নিন','Rover name':'রোভারের নাম',
  'Change parts':'যন্ত্রাংশ বদলান','Arrange parts':'অংশ সাজান','Total':'মোট','Back':'ফিরুন','Next':'পরবর্তী',
  'Customize parts':'যন্ত্রাংশ বেছে নিন','Place parts by hand':'নিজে যন্ত্রাংশ বসান',
  'Build on yard':'আঙিনায় ভবন তৈরি করুন','Customize building':'ভবন সাজান',
  'Choose a building for this yard spot.':'আঙিনার এই জায়গার জন্য ভবন বেছে নিন।',
  'Farm buildings unlock at level 2.':'দ্বিতীয় স্তরে খামারের ভবন খুলবে।',
  'Suggested':'প্রস্তাবিত','Show locked buildings':'বন্ধ ভবন দেখান',
  'Place building':'ভবন স্থাপন করুন','Suggested parts':'প্রস্তাবিত অংশ','No parts':'অংশ ছাড়া',
  'Frame load':'ফ্রেমের ভার','The frame cannot carry these parts.':'ফ্রেম এই অংশগুলোর ভার বহন করতে পারবে না।',
  'When should it work?':'কখন কাজ করবে?','Automatic daily':'প্রতিদিন স্বয়ংক্রিয়ভাবে','Send manually':'নিজে পাঠান',
  'The rover uses its fitted tool when you advance the day. Fuel and seeds are charged when needed.':'দিন এগোলে রোভার লাগানো যন্ত্র দিয়ে কাজ করবে। প্রয়োজনে জ্বালানি ও বীজের খরচ হবে।',
  'The rover waits until you send it from the farm.':'খামার থেকে পাঠানো পর্যন্ত রোভার অপেক্ষা করবে।',
  'Save program and edit parts':'প্রোগ্রাম সংরক্ষণ করে অংশ বদলান','Edit rover parts':'রোভারের অংশ বদলান',
  'Remove some attachments or add a frame.':'কিছু অংশ সরান অথবা আরেকটি ফ্রেম যোগ করুন।',
  'More land is available':'আরও জমি পাওয়া যাবে','Open the next plot':'পরের জমি খুলুন',
  'Expand farm':'খামার বাড়ান','Later':'পরে',
  'Label color':'লেবেলের রং','Forest':'বন সবুজ','Berry':'বেরি','Ocean':'সমুদ্র নীল','Sun':'সোনালি',
  'Sell crops to earn more coins.':'আরও কয়েন পেতে ফসল বিক্রি করুন।',
  'Save rover draft':'রোভারের খসড়া সংরক্ষণ','Design another rover':'আরেকটি রোভার বানান',
  'Rover draft saved. Choose its behavior and run a functional check.':'খসড়া সংরক্ষিত। কাজ বেছে রোভার পরীক্ষা করুন।',
  'Frame':'ফ্রেম','Wheels':'চাকা','Sensor':'সেন্সর','Farm tool':'কৃষির যন্ত্র',
  'Timber frame':'কাঠের ফ্রেম','Steel frame':'স্টিলের ফ্রেম','Small wheels':'ছোট চাকা','Wide wheels':'চওড়া চাকা',
  'Camera':'ক্যামেরা','Lidar':'লাইডার','Light frame':'হালকা ফ্রেম','More load capacity, heavier':'বেশি ভার বহন করে, ওজন বেশি',
  'Light wheels':'হালকা চাকা','More grip and torque, heavier':'গ্রিপ ও টর্ক বেশি, ওজনও বেশি',
  'Visual target scan':'ক্যামেরায় লক্ষ্য শনাক্ত','Range sensing for target scans':'দূরত্ব মেপে লক্ষ্য শনাক্ত',
  'Water planted crops':'লাগানো ফসলে পানি দিন','Collect ripe crops':'পাকা ফসল সংগ্রহ করুন',
  'Choose the base of your rover.':'রোভারের ভিত্তি বেছে নিন।','Choose the wheels for both sides.':'দুই পাশের চাকা বেছে নিন।',
  'Choose how your rover observes the field.':'রোভার কীভাবে মাঠ দেখবে বেছে নিন।','Choose the farm job your rover can do.':'রোভারের কৃষিকাজ বেছে নিন।',
  'Tap a highlighted square to extend the frame, or keep the compact base.':'ফ্রেম বাড়াতে চিহ্নিত ঘরে চাপ দিন, অথবা বর্তমানটি রাখুন।',
  'Choose a job':'কাজ বেছে নিন','Fitted tool':'লাগানো যন্ত্র','Daily work':'প্রতিদিনের কাজ','Manual dispatch':'নিজে পাঠান',
  'After deployment, use the fitted tool when you advance the day.':'খামারে পাঠানোর পর দিন এগোলে লাগানো যন্ত্র কাজ করবে।',
  'Drive and scan in the test. Send the rover to work yourself.':'পরীক্ষায় চলবে ও স্ক্যান করবে। কাজে নিজে পাঠাবেন।',
  'Check rover':'রোভার পরীক্ষা করুন','Deploy to farm':'খামারে পাঠান','Update farm rover':'খামারের রোভার হালনাগাদ করুন',
  'Checking rover…':'রোভার পরীক্ষা চলছে…','Behavior settings':'কাজের সেটিংস','Advanced · edit blocks':'উন্নত · ব্লক সম্পাদনা',
  'Functional check passed':'কার্যকারিতা পরীক্ষায় উত্তীর্ণ','Drive test passed':'চালনা পরীক্ষায় উত্তীর্ণ',
  'Changes need a new check':'পরিবর্তনের পর আবার পরীক্ষা করুন','Ready for a functional check':'পরীক্ষার জন্য প্রস্তুত',
  'Custom behavior':'নিজের নির্ধারিত কাজ',
};

const bn:Record<string,string>={
  'Land open':'জমি খুলেছে','Harvested':'ফসল সংগ্রহ হয়েছে','Building':'নির্মাণ চলছে','Upgrading':'উন্নয়ন চলছে',
  'Center plot':'জমির খণ্ডটি মাঝখানে আনুন',
  'Sale receipt':'বিক্রির রসিদ','Product made and sold':'পণ্য তৈরি ও বিক্রি হয়েছে',
  'After tax and debt repayment.':'কর ও ঋণ পরিশোধের পরে।','Return to farm':'খামারে ফিরুন',
  'Tend farm':'খামারের কাজ করুন',
  'Add a part (optional)':'যন্ত্রাংশ যোগ করুন (ঐচ্ছিক)','Added':'যোগ করা হয়েছে',
  'Change finish':'রং বদলান','coins':'কয়েন','Move':'সরান','Place':'স্থাপন করুন',
  'Farm':'খামার','Build':'তৈরি করুন','Market':'বাজার','Rovers':'রোভার','Menu':'মেনু',
  'Close':'বন্ধ করুন','Farm guide':'খামারের নির্দেশিকা','Show me':'দেখান',
  'Plant your first crop':'প্রথম ফসল লাগান','Water the crop':'ফসলে পানি দিন',
  'Advance the day':'পরের দিন শুরু করুন','Harvest the crop':'ফসল সংগ্রহ করুন',
  'Sell your crops':'ফসল বিক্রি করুন','Expand your farm':'খামার বাড়ান',
  'Open Robot studio':'রোবট স্টুডিও খুলুন','Test and deploy a rover':'রোভার পরীক্ষা ও মোতায়েন করুন',
  'Open Studio':'স্টুডিও খুলুন','Make crop products or design a rover for your farm.':'ফসলের পণ্য তৈরি করুন অথবা খামারের জন্য রোভার ডিজাইন করুন।',
  'Test rover':'রোভার পরীক্ষা করুন','Claim supplies':'সরঞ্জাম নিন','Claim supplies · +12':'সরঞ্জাম নিন · +12',
  'Deliver crop order':'ফসলের অর্ডার পৌঁছে দিন',
  'Advance until crops ripen':'ফসল পাকতে দিন',
  'Level up to expand':'খামার বাড়াতে স্তর উন্নত করুন','Open studio':'স্টুডিও খুলুন','Continue':'এগিয়ে যান',
  'Water crop':'ফসলে পানি দিন','Advance day':'পরের দিন শুরু করুন','Harvest':'সংগ্রহ করুন',
  'Sell crops':'ফসল বিক্রি করুন','Level up':'স্তর উন্নত করুন','Farm market':'খামারের বাজার',
  'Farm work':'খামারের কাজ','Farm options':'খামারের বিকল্প','Choose seeds':'বীজ বেছে নিন',
  'Seeds':'বীজ','Plot':'জমির খণ্ড','Empty':'খালি','Planted':'লাগানো','Watered':'পানি দেওয়া হয়েছে',
  'Ripe':'পাকা','Locked':'বন্ধ','Tomato':'টমেটো','Beans':'শিম','Rice':'ধান',
  'Farm buildings':'খামারের ভবন','Customize building':'ভবন সাজান','Customize':'সাজান',
  'Design & place':'নকশা করে স্থাপন করুন',
  'Send a rover':'রোভার পাঠান','Work manually':'নিজে কাজ করুন','plots':'জমির খণ্ড','fuel coins':'জ্বালানির কয়েন','seed coins':'বীজের কয়েন',
  'Manage building':'ভবন পরিচালনা করুন','Upgrade':'উন্নত করুন','Level':'স্তর','Under construction':'নির্মাণ চলছে',
  'Building name':'ভবনের নাম','Save name':'নাম সংরক্ষণ করুন',
  'Estimated payout':'আনুমানিক প্রাপ্তি',
  'Rain':'বৃষ্টি','Hot and dry':'গরম ও শুষ্ক','Clear weather':'পরিষ্কার আবহাওয়া',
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
  'Suggest best mix':'সেরা মিশ্রণের পরামর্শ','Value over raw crops':'কাঁচা ফসলের তুলনায় মূল্য',
  'Today’s buyers favor':'আজ ক্রেতাদের পছন্দ','up to 12% extra on base value':'মূল্যের ওপর সর্বোচ্চ ১২% বেশি',
  'of base value':'মূল্যের ওপর','when sold':'বিক্রি করলে',
  'Deployed':'খামারে আছে','Checked':'পরীক্ষিত','Draft':'খসড়া','Edit draft':'খসড়া সম্পাদনা',
  'Copy design':'নকশা কপি করুন','Remove design':'নকশা সরান','Confirm removal':'সরানো নিশ্চিত করুন',
  'Review removal':'সরানোর তথ্য দেখুন','Design library is full. Remove an unused design to make room.':'নকশার তালিকা পূর্ণ। অব্যবহৃত নকশা সরিয়ে জায়গা করুন।',
};

export function farmText(language:PlayerLanguage,text:string):string {
  if(language==='en') return text;
  if(roverBn[text]) return roverBn[text];
  if(bn[text]) return bn[text];
  let m:RegExpMatchArray|null;
  if((m=text.match(/^Career step (\d+) \/ (\d+)$/))) return `ক্যারিয়ারের ধাপ ${m[1]} / ${m[2]}`;
  if((m=text.match(/^Claim \+(\d+) coins$/))) return `নিন +${m[1]} কয়েন`;
  if((m=text.match(/^Tend farm · (\d+) plots(?: · (\d+) coins)?$/)))
    return `${m[1]} খণ্ডে কাজ করুন${m[2]?` · ${m[2]} কয়েন`:''}`;
  if((m=text.match(/^Unlocks at level (\d+)$/))) return `স্তর ${m[1]} এ খুলবে`;
  if((m=text.match(/^Step (\d+) of (\d+)$/))) return `ধাপ ${m[1]} / ${m[2]}`;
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
