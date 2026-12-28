import React, { useState } from 'react';
import { filterLearningResources, RESOURCE_FORMATS, RESOURCE_TOPICS } from '../game/learningResources';

export function LearningResourceLibrary({ onOpenLesson }: { onOpenLesson: (id: string) => void }) {
  const [query,setQuery] = useState('');
  const [topic,setTopic] = useState('All');
  const [format,setFormat] = useState('All');
  const resources = filterLearningResources(query,topic,format);
  return <section className="space-y-4 rounded-xl border border-[#174D36]/15 bg-white p-4 sm:p-6" aria-label="Learning resource library">
    <h2 className="text-xl font-semibold text-[#174D36]">Resource library</h2>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="space-y-1 text-sm font-medium">Search
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Try precision, ROS or motor" className="block w-full rounded border border-[#174D36]/30 px-3 py-2" />
      </label>
      <label className="space-y-1 text-sm font-medium">Topic
        <select value={topic} onChange={e => setTopic(e.target.value)} className="block w-full rounded border border-[#174D36]/30 bg-white px-3 py-2">
          {['All',...RESOURCE_TOPICS].map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label className="space-y-1 text-sm font-medium">Format
        <select value={format} onChange={e => setFormat(e.target.value)} className="block w-full rounded border border-[#174D36]/30 bg-white px-3 py-2">
          {['All',...RESOURCE_FORMATS].map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
    </div>
    <p role="status" className="text-sm text-[#526457]">{resources.length} resources</p>
    {resources.length === 0 && <button type="button" onClick={() => { setQuery(''); setTopic('All'); setFormat('All'); }} className="text-sm underline">Clear filters</button>}
    <ul className="grid gap-3 md:grid-cols-2">{resources.map(resource => <li key={resource.id} className="space-y-2 rounded-lg border border-[#174D36]/15 p-4">
      <p className="text-xs font-semibold text-[#526457]">{resource.topic} · {resource.format}</p>
      <a href={resource.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#174D36] underline">
        {resource.title}<span className="sr-only"> (opens in a new tab)</span>
      </a>
      <p className="text-xs text-[#526457]">{resource.author} · Reviewed {resource.reviewedAt}</p>
      <button type="button" onClick={() => onOpenLesson(resource.lessonId)} className="text-xs font-semibold text-[#174D36] underline">Open related lesson</button>
    </li>)}</ul>
  </section>;
}
