import React from 'react';
import { createRoot } from 'react-dom/client';
import { FieldControlPractice } from '../../src/components/FieldControlPractice';
import { DEFAULT_FIELD_INPUT } from '../../src/game/verifiedFieldInput';
import '../../src/index.css';
createRoot(document.getElementById('root')!).render(<FieldControlPractice settings={DEFAULT_FIELD_INPUT} />);
