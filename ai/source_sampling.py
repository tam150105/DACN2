"""Deterministic complete anchor-source coverage with balanced legacy replay."""
import random
from collections import defaultdict
from torch.utils.data import Sampler


class SourceCoverageSampler(Sampler):
    def __init__(self, records, anchor='skincare', seed=42):
        self.groups=defaultdict(list)
        for index,row in enumerate(records):self.groups[row['source']].append(index)
        if anchor not in self.groups:raise ValueError('Coverage source is absent: '+anchor)
        self.draws=len(self.groups[anchor]);self.seed=seed;self.epoch=0;self.anchor=anchor

    def set_epoch(self, epoch):self.epoch=epoch

    def __len__(self):return self.draws*len(self.groups)

    def __iter__(self):
        rng=random.Random(self.seed+self.epoch)
        indices=[]
        for source in sorted(self.groups):
            selected=[]
            while len(selected)<self.draws:
                cycle=list(self.groups[source]);rng.shuffle(cycle)
                selected.extend(cycle[:self.draws-len(selected)])
            indices.extend(selected)
        rng.shuffle(indices)
        return iter(indices)

    def plan(self):
        return {source:{'rows':len(rows),'draws_per_epoch':self.draws,
            'unique_per_epoch':min(len(rows),self.draws),
            'repeated_draws_per_epoch':max(0,self.draws-len(rows))}
            for source,rows in sorted(self.groups.items())}
