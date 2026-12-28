export const RESOURCE_TOPICS = ['Mechanics','Electronics','Motors','Sensors','Control','ROS','Machine learning','Farming'] as const;
export const RESOURCE_FORMATS = ['Course','Video','Docs','Exercises','Tool'] as const;
export type ResourceTopic = typeof RESOURCE_TOPICS[number];
export type ResourceFormat = typeof RESOURCE_FORMATS[number];
export type LearningResource = {
  id: string; title: string; url: string; author: string; topic: ResourceTopic; format: ResourceFormat;
  lessonId: string; reviewedAt: string;
};
const reviewedAt = '2026-12-27';
export const LEARNING_RESOURCES: readonly LearningResource[] = [
  { id:'torque', title:'Torque', url:'https://openstax.org/books/university-physics-volume-1/pages/10-6-torque', author:'OpenStax', topic:'Mechanics', format:'Docs', lessonId:'rover-anatomy', reviewedAt },
  { id:'robot-motion', title:'Foundations of Robot Motion', url:'https://modernrobotics.northwestern.edu/nu-gm-book-resource/foundations-of-robot-motion/', author:'Northwestern University', topic:'Mechanics', format:'Video', lessonId:'rover-anatomy', reviewedAt },
  { id:'shape-cast', title:'Scene Queries and Shape Casting', url:'https://rapier.rs/docs/user_guides/javascript/scene_queries/', author:'Rapier', topic:'Mechanics', format:'Docs', lessonId:'collision-basics', reviewedAt },
  { id:'arduino-basics', title:'Arduino learning guides', url:'https://docs.arduino.cc/learn/', author:'Arduino', topic:'Electronics', format:'Docs', lessonId:'embedded-control', reviewedAt },
  { id:'analog', title:'MicroPython Analog I/O', url:'https://docs.arduino.cc/micropython/basics/analog-io', author:'Arduino', topic:'Electronics', format:'Docs', lessonId:'embedded-control', reviewedAt },
  { id:'servo', title:'Servo Motor Basics with Arduino', url:'https://docs.arduino.cc/learn/electronics/servo-motors', author:'Arduino', topic:'Motors', format:'Docs', lessonId:'motor-control-basics', reviewedAt },
  { id:'dc-motor', title:'Transistor Motor Control', url:'https://docs.arduino.cc/learn/electronics/transistor-motor-control/', author:'Arduino', topic:'Motors', format:'Docs', lessonId:'motor-control-basics', reviewedAt },
  { id:'opencv', title:'Image Processing in OpenCV', url:'https://docs.opencv.org/4.x/d2/d96/tutorial_py_table_of_contents_imgproc.html', author:'OpenCV', topic:'Sensors', format:'Docs', lessonId:'field-sensing', reviewedAt },
  { id:'motion-control', title:'Motion Control with Torque or Force Inputs', url:'https://modernrobotics.northwestern.edu/nu-gm-book-resource/11-4-motion-control-with-torque-or-force-inputs-part-1-of-3/', author:'Northwestern University', topic:'Control', format:'Video', lessonId:'motor-control-basics', reviewedAt },
  { id:'trajectory', title:'Point-to-Point Trajectories', url:'https://modernrobotics.northwestern.edu/nu-gm-book-resource/9-1-and-9-2-point-to-point-trajectories-part-1-of-2/', author:'Northwestern University', topic:'Control', format:'Video', lessonId:'path-planning', reviewedAt },
  { id:'ros-nodes', title:'Understanding ROS 2 Nodes', url:'https://github.com/ros2/ros2_documentation/blob/rolling/source/ROS-Framework/nodes/Working-with-nodes/Understanding-ROS2-Nodes/Understanding-ROS2-Nodes.rst', author:'ROS 2 documentation', topic:'ROS', format:'Docs', lessonId:'embedded-control', reviewedAt },
  { id:'ros-topics', title:'About ROS 2 Topics', url:'https://github.com/ros2/ros2_documentation/blob/rolling/source/ROS-Framework/interfaces/About-Topics.rst', author:'ROS 2 documentation', topic:'ROS', format:'Docs', lessonId:'autonomy-stack', reviewedAt },
  { id:'ml-crash', title:'Machine Learning Crash Course', url:'https://developers.google.com/machine-learning/crash-course', author:'Google for Developers', topic:'Machine learning', format:'Course', lessonId:'vision-dataset-basics', reviewedAt },
  { id:'ml-metrics', title:'Accuracy, Recall and Precision', url:'https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall', author:'Google for Developers', topic:'Machine learning', format:'Docs', lessonId:'hf-model-evaluation', reviewedAt },
  { id:'ml-exercises', title:'Machine Learning Crash Course Exercises', url:'https://developers.google.com/machine-learning/crash-course/exercises', author:'Google for Developers', topic:'Machine learning', format:'Exercises', lessonId:'hf-model-evaluation', reviewedAt },
  { id:'hf-vision', title:'Community Computer Vision Course', url:'https://huggingface.co/learn/computer-vision-course/en/unit0/welcome/welcome', author:'Hugging Face community', topic:'Machine learning', format:'Course', lessonId:'vision-dataset-basics', reviewedAt },
  { id:'hf-model-cards', title:'Model Cards', url:'https://huggingface.co/docs/hub/model-cards', author:'Hugging Face', topic:'Machine learning', format:'Docs', lessonId:'hf-model-evaluation', reviewedAt },
  { id:'hf-hub', title:'Hugging Face Model Hub', url:'https://huggingface.co/models', author:'Hugging Face', topic:'Machine learning', format:'Tool', lessonId:'hf-model-evaluation', reviewedAt },
  { id:'hf-llm', title:'LLM Course', url:'https://huggingface.co/learn/llm-course/chapter1/1', author:'Hugging Face', topic:'Machine learning', format:'Course', lessonId:'vision-dataset-basics', reviewedAt },
  { id:'water', title:'Simple Irrigation Calendars', url:'https://www.fao.org/4/w4367e/w4367e09.htm', author:'FAO', topic:'Farming', format:'Docs', lessonId:'farm-water-budget', reviewedAt },
  { id:'crop-water', title:'Estimating Crop Water Requirements', url:'https://www.fao.org/4/w3094e/w3094e06.htm', author:'FAO', topic:'Farming', format:'Docs', lessonId:'farm-water-budget', reviewedAt },
];

export function filterLearningResources(query: string, topic: string, format: string): LearningResource[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return LEARNING_RESOURCES.filter(resource =>
    (topic === 'All' || resource.topic === topic) && (format === 'All' || resource.format === format) &&
    words.every(word => [resource.title,resource.author,resource.topic,resource.format].join(' ').toLowerCase().includes(word)));
}
