---
id: tut-states-and-styling
section: tutorials
title: "States and styling"
order: 20
teaches: [states]
mentions: [state-styling, colors]
indexTerms: [state, declaration, style, color, shape]
---

# States and styling

Most states are inferred from transitions, but you can **declare** a state explicitly to give it a style. A declaration is `state Name { … };` with style keys inside.

```fsl {teaches: states, run: true}
state On : {
  background-color : green;
};

Off 'flip' -> On 'flip' -> Off;
```

Inside the block you can set `background-color`, `text-color`, `border-color`, `shape`, `corners`, and more — the same vocabulary the autocomplete offers after a `:`. Declared or not, a state still participates in transitions exactly the same way.

When several states share a style, name them all in one declaration, separated by commas, like a CSS selector list. A state can be declared more than once, and its declarations merge, with later settings winning. So the shared style goes in the list, and each state's own declaration adds what is unique to it, such as a label:

```fsl {teaches: states, run: true}
state Red, Yellow, Green : {
  background-color : tan;
  shape            : circle;
};

state Red    : { label : "Stop";    };
state Yellow : { label : "Caution"; };
state Green  : { label : "Go";      };

Red 'next' -> Green 'next' -> Yellow 'next' -> Red;
```

A comma list works exactly like writing one `state` declaration per name. A state can still have only one label, so giving it two labels in different declarations is an error.
