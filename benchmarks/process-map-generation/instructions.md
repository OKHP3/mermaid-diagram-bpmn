Draw the process below as a diagram in the `process-map` language.

Use every name in double quotes from the description exactly as it is written, and add no steps of your own. You may add
gateways where paths split or join. Give every start and end event a label. Answer with one fenced code block and nothing
else.

The language, in short:

```text
process-map
accTitle: Short title
accDescr: One or two sentences on what happens

start s1 "Label"                          also start:message, start:timer
task t1 "Label"                           also task:user, task:service, task:send, task:receive, task:manual
end e1 "Label"                            also end:message, end:error
intermediate:timer i1 "Label"             also intermediate:message
boundary:timer b1 "Label" on t1           stops t1; add non-interrupting to let t1 go on
xor g1 "Question?"                        one path; and = all paths at once; or = one or more paths
event-gateway g2                          the first event that happens decides

subprocess sp1 "Label" {                  a step with steps of its own, on their own lines
}

pool p1 "Participant" {                   lanes and elements of one participant, on their own lines
  lane l1 "Role" {
  }
}
pool p2 "Other participant"               a participant whose steps are not shown

s1 --> t1                                 sequence flow, inside one pool
g1 --> t2: "yes"                          with a label
t1 ~~> p2: "Label"                        message between two pools
```

One statement goes on each line. Every element needs an id of its own, and flows use the ids.

The process:

