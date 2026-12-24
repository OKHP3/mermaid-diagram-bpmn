import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawnElements, readXml, score } from './score-proposed-syntax.mjs';

const model = (process, shapes, participants = '') => `<?xml version="1.0"?>
<semantic:definitions xmlns:semantic="http://www.omg.org/spec/BPMN/20100524/MODEL">
  <!-- <semantic:task id="commented"/> -->
  <semantic:collaboration id="c">${participants}</semantic:collaboration>
  ${process}
  <di:BPMNPlane id="plane">${shapes.map((id) => `<di:BPMNShape id="s_${id}" bpmnElement="semantic:${id}"/>`).join('')}</di:BPMNPlane>
</semantic:definitions>`;

const BOOKING = model(
  `<semantic:process id="p">
    <semantic:startEvent id="start"/>
    <semantic:serviceTask id="book" name='Book "A &gt; B"'>
      <semantic:extensionElements><vendor:task id="vendor"/></semantic:extensionElements>
    </semantic:serviceTask>
    <semantic:boundaryEvent id="undo" attachedToRef="book"><semantic:compensateEventDefinition/></semantic:boundaryEvent>
    <semantic:boundaryEvent id="late" attachedToRef="book" cancelActivity="false"/>
    <semantic:serviceTask id="cancel" isForCompensation="true"/>
    <semantic:exclusiveGateway id="ok" default="yes"/>
    <semantic:textAnnotation id="note"/>
    <semantic:sequenceFlow id="back" sourceRef="book" targetRef="start"/>
    <semantic:sequenceFlow id="yes" sourceRef="book" targetRef="ok"/>
    <semantic:association id="compensate" sourceRef="undo" targetRef="cancel"/>
    <semantic:association id="comment" sourceRef="note" targetRef="book"/>
  </semantic:process>`,
  ['start', 'book', 'book', 'undo', 'late', 'cancel', 'ok', 'note', 'back', 'yes', 'compensate', 'comment'],
);

test('reads both kinds of quotes and leaves comments and vendor extensions out', () => {
  const [definitions] = readXml(BOOKING).children;
  const book = definitions.children.find((node) => node.tag === 'process').children.find((node) => node.attrs.id === 'book');
  assert.equal(book.attrs.name, 'Book "A &gt; B"');
  assert.deepEqual(book.children, []);
});

test('counts each drawn element once and names what is lost', () => {
  const result = score({ booking: drawnElements(BOOKING) });
  assert.equal(result.elements, 11);
  assert.deepEqual(result.lost, {
    'non-interrupting boundary event': 1,
    'loop, multi-instance or compensation marker': 1,
    'default flow marker': 1,
  });
  assert.deepEqual(result.whole, []);
});

test('finds the elements that a proposed check refuses', () => {
  assert.deepEqual(score({ booking: drawnElements(BOOKING) }).refused, {
    'o09: no sequence flow into a start event': ['booking sequenceFlow back'],
    'o05: one end of an association is an artifact': ['booking association compensate'],
  });
});

test('finds bare lanes beside a pool, and accepts them without one', () => {
  const process = (id, lane) => `<semantic:process id="${id}"><semantic:laneSet id="ls_${id}"><semantic:lane id="${lane}"/></semantic:laneSet></semantic:process>`;
  const pool = '<semantic:participant id="pool" processRef="p1"/>';
  const both = model(process('p1', 'inside') + process('p2', 'bare'), ['pool', 'inside', 'bare'], pool);
  assert.deepEqual(score({ both: drawnElements(both) }).refused, {
    'o07: no lane outside a pool once there is a pool': ['both lane bare'],
  });
  assert.deepEqual(score({ one: drawnElements(model(process('p2', 'bare'), ['bare'])) }), {
    elements: 1,
    lost: {},
    refused: {},
    whole: ['one'],
  });
});
