"""Exact finite-menu minimax utility retention, using rational vertices."""
from fractions import Fraction as F
from itertools import combinations, permutations
import hashlib
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parent


def solve_linear(matrix, values):
    n=len(values)
    a=[list(row)+[value] for row,value in zip(matrix,values)]
    for j in range(n):
        pivot=next((i for i in range(j,n) if a[i][j]),None)
        if pivot is None:return None
        a[j],a[pivot]=a[pivot],a[j]
        scale=a[j][j];a[j]=[x/scale for x in a[j]]
        for i in range(n):
            if i==j or not a[i][j]:continue
            factor=a[i][j];a[i]=[x-factor*y for x,y in zip(a[i],a[j])]
    return tuple(row[-1] for row in a)


def mixture(payoffs):
    actions=len(payoffs[0])
    faces=[list(row)+[F(-1)] for row in payoffs]
    faces.extend([[F(int(i==j)) for i in range(actions)]+[F(0)] for j in range(actions)])
    candidates=[]
    for active in combinations(faces,actions):
        x=solve_linear([[F(1)]*actions+[F(0)],*active],[F(1)]+[F(0)]*actions)
        if x is None:continue
        p,t=x[:-1],x[-1]
        if min(p)<0 or t<0:continue
        if any(sum(v*w for v,w in zip(row,p))<t for row in payoffs):continue
        candidates.append((t,p))
    if not candidates:raise ArithmeticError('No exact game vertex')
    best=max(t for t,p in candidates)
    p=min(p for t,p in candidates if t==best)
    return {'retention':best,'p':p}


def best_two(payoffs):
    actions=len(payoffs[0]);answers=[]
    for i,j in combinations(range(actions),2):
        options={F(0),F(1)}
        lines=[(row[i]-row[j],row[j]) for row in payoffs]
        for (a,b),(c,d) in combinations(lines,2):
            if a!=c:
                x=(d-b)/(a-c)
                if 0<=x<=1:options.add(x)
        for x in options:
            p=tuple(x if k==i else 1-x if k==j else F(0) for k in range(actions))
            t=min(sum(v*w for v,w in zip(row,p)) for row in payoffs)
            answers.append((t,p))
    best=max(t for t,p in answers)
    return {'retention':best,'p':min(p for t,p in answers if t==best)}


def game(posteriors,utility):
    rewards=[[sum(p*u for p,u in zip(posterior,action)) for action in zip(*utility)] for posterior in posteriors]
    best=[max(row) for row in rewards]
    if min(best)<=0:raise ArithmeticError('Frozen cohort expected positive best utilities')
    normalized=[[x/b for x in row] for row,b in zip(rewards,best)]
    actions=len(utility[0])
    pure_values=[min(row[a] for row in normalized) for a in range(actions)]
    pure=max(pure_values)
    pure_p=min(tuple(F(int(a==j)) for a in range(actions)) for j,t in enumerate(pure_values) if t==pure)
    uniform=tuple([F(1,actions)]*actions)
    return {'posteriors':posteriors,'expected_utilities':rewards,'best_utilities':best,'normalized':normalized,
            'all':mixture(normalized),'two':best_two(normalized),'pure':{'retention':pure,'p':pure_p},
            'uniform':{'retention':min(sum(row)/actions for row in normalized),'p':uniform},'group_aware_upper':F(1)}


def ratio(values):
    largest=F(1)
    for a,b in combinations(values,2):
        if bool(a)!=bool(b):return 'infinity'
        if a and b:largest=max(largest,a/b,b/a)
    return largest


def main():
    out=ROOT/(sys.argv[1] if len(sys.argv)>1 else 'first-run');out.mkdir(exist_ok=False)
    protocol=json.loads((ROOT/'PROTOCOL.json').read_text())
    priors=sorted(set(permutations([F(1,8),F(2,8),F(5,8)])))+[(F(1,3),)*3]
    triples=sorted([*combinations(range(7),3),*((i,i,i) for i in range(7))])
    results=[]
    for triple in triples:
        for channel in protocol['channels']:
            rows=[[F(x) for x in row] for row in channel['class_rows']]
            for safe in [None,F(1,8),F(1,4),F(1,2)]:
                utility=[[F(int(i==j)) for j in range(3)]+([safe] if safe is not None else []) for i in range(3)]
                signals=[]
                for signal in range(len(rows[0])):
                    posteriors=[];masses=[]
                    for idx in triple:
                        joint=[priors[idx][c]*rows[c][signal] for c in range(3)]
                        mass=sum(joint);assert mass>0;masses.append(mass)
                        posteriors.append([p/mass for p in joint])
                    result=game(posteriors,utility)
                    result.update(signal=signal,signal_masses=masses,predictive_maxratio=max((ratio([post[c] for post in posteriors]) for c in range(3)),key=lambda x:float('inf') if x=='infinity' else x))
                    signals.append(result)
                values={method:min(signal[method]['retention'] for signal in signals) for method in ['all','two','pure','uniform']}
                results.append({'id':f'{len(results):04d}','prior_indices':triple,'priors':[priors[i] for i in triple],
                                'channel':channel['id'],'safe_utility':safe,'utility':utility,'fair_treatment_maxratio':F(1),
                                'signals':signals,'retention':values,'primary_delta':values['all']-values['two']})
                if len(results)%20==0:
                    (out/'status.json').write_text(json.dumps({'state':'running','completed_cases':len(results)})+'\n')
                    print(json.dumps({'completed_cases':len(results)}),flush=True)
    assert len(results)==840 and sum(len(x['signals']) for x in results)==1848
    anchor=game([[F(8,9),F(1,9)],[F(5,9),F(4,9)]],[[F(0),F(2,9)],[F(1),F(2,9)]])
    assert anchor['all']['retention']==F(3,4) and anchor['all']['p']==(F(1,2),F(1,2)) and anchor['pure']['retention']==F(1,2)
    deltas=sorted(x['primary_delta'] for x in results)
    summary={'cases':840,'signal_games':1848,'improved':sum(x>0 for x in deltas),'tied':sum(x==0 for x in deltas),
             'regressed':sum(x<0 for x in deltas),'min_delta':deltas[0],'median_delta':(deltas[419]+deltas[420])/2,'max_delta':deltas[-1]}
    payload={'protocol_sha256':hashlib.sha256((ROOT/'PROTOCOL.json').read_bytes()).hexdigest(),'cases':results,'anchor':anchor,'summary':summary}
    (out/'results.json').write_text(json.dumps(payload,default=lambda x:str(x) if isinstance(x,F) else x,indent=2)+'\n')
    (out/'status.json').write_text(json.dumps({'state':'complete','completed_cases':840})+'\n')
    print(json.dumps({'state':'complete','completed_cases':840}),flush=True)


if __name__=='__main__':main()
