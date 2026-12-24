import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawnElements, FORMATS, readXml, score } from './score-reference-models.mjs';

const MODEL = `<?xml version="1.0"?>
<semantic:definitions xmlns:semantic="http://www.omg.org/spec/BPMN/20100524/MODEL">
  <!-- <semantic:task id="commented"/> -->
  <semantic:collaboration id="c"><semantic:participant id="pool" processRef="p"/></semantic:collaboration>
  <semantic:process id="p">
    <semantic:laneSet id="ls"><semantic:lane id="lane"/></semantic:laneSet>
    <semantic:startEvent id="start"><semantic:messageEventDefinition/></semantic:startEvent>
    <semantic:userTask id="check" name='Check "A &gt; B"'>
      <semantic:extensionElements><vendor:task id="vendor"/></semantic:extensionElements>
    </semantic:userTask>
    <semantic:boundaryEvent id="late" attachedToRef="check" cancelActivity="false"><semantic:timerEventDefinition/></semantic:boundaryEvent>
    <semantic:exclusiveGateway id="ok" default="yes"/>
    <semantic:endEvent id="end"/>
    <semantic:sequenceFlow id="f1" sourceRef="start" targetRef="check"/>
    <semantic:sequenceFlow id="yes" name="Yes" sourceRef="ok" targetRef="end"/>
    <semantic:sequenceFlow id="cut" sourceRef="ok" targetRef="hidden"/>
    <semantic:task id="hidden"/>
  </semantic:process>
  <di:BPMNPlane id="plane">
    ${['pool', 'lane', 'start', 'check', 'check', 'late', 'ok', 'end'].map((id) => `<di:BPMNShape id="s_${id}" bpmnElement="semantic:${id}"/>`).join('')}
    ${['f1', 'yes', 'cut'].map((id) => `<di:BPMNEdge bpmnElement="${id}"></di:BPMNEdge>`).join('')}
  </di:BPMNPlane>
</semantic:definitions>`;

test('reads local names, both kinds of quotes and nesting, and leaves vendor extensions out', () => {
  const [definitions] = readXml(MODEL).children;
  const process = definitions.children.find((node) => node.tag === 'process');
  const check = process.children.find((node) => node.attrs.id === 'check');
  assert.equal(check.attrs.name, 'Check "A &gt; B"');
  assert.deepEqual(check.children, []);
});

test('counts every drawn element once', () => {
  assert.deepEqual(
    drawnElements(MODEL).map((element) => element.type),
    ['participant', 'lane', 'startEvent', 'userTask', 'boundaryEvent', 'exclusiveGateway', 'endEvent', 'sequenceFlow', 'sequenceFlow', 'sequenceFlow'],
  );
});

test('scores both formats and names what is lost', () => {
  const models = { sample: drawnElements(MODEL) };
  const here = score(models, FORMATS['this project']);
  assert.deepEqual(here.total, { exact: 6, reduced: 3, none: 1 });
  assert.deepEqual(here.why, {
    'reduced: event trigger': 1,
    'reduced: boundary event': 1,
    'reduced: label on a default flow': 1,
    'none: flow to an element that cannot be written': 1,
  });
  const upstream = score(models, FORMATS['mermaid-js/mermaid#8167']);
  assert.deepEqual(upstream.why, { 'reduced: non-interrupting boundary event': 1, 'reduced: default flow marker': 1 });
  assert.equal(upstream.whole, 0);
});
