"""Verify exact utility games with independently solved dual certificates."""
from fractions import Fraction
from itertools import combinations, permutations
from math import lcm, prod
import hashlib
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parent
Q=Fraction


def determinant(rows):
    scales=[lcm(*(x.denominator for x in row)) for row in rows]
    a=[[int(x*scale) for x in row] for row,scale in zip(rows,scales)]
    n=len(a);previous=1;sign=1
    for k in range(n-1):
        chosen=next((r for r in range(k,n) if a[r][k]),None)
        if chosen is None:return Q(0)
        if chosen!=k:a[chosen],a[k]=a[k],a[chosen];sign=-sign
        pivot=a[k][k]
        for i in range(k+1,n):
            for j in range(k+1,n):
                numerator=a[i][j]*pivot-a[i][k]*a[k][j]
                assert numerator%previous==0
                a[i][j]=numerator//previous
            a[i][k]=0
        previous=pivot
    return Q(sign*a[-1][-1],prod(scales))


def cramer(rows,values):
    denominator=determinant(rows)
    if not denominator:return None
    n=len(rows);answer=[]
    for col in range(n):
        changed=[[values[i] if j==col else rows[i][j] for j in range(n)] for i in range(n)]
        answer.append(determinant(changed)/denominator)
    return tuple(answer)


def dual_bound(payoffs):
    groups=len(payoffs);actions=len(payoffs[0])
    constraints=[[payoffs[g][a] for g in range(groups)]+[Q(-1)] for a in range(actions)]
    constraints += [[Q(int(g==j)) for g in range(groups)]+[Q(0)] for j in range(groups)]
    first=[Q(1)]*groups+[Q(0)];values=[Q(1)]+[Q(0)]*groups
    feasible=[]
    for active in combinations(constraints,groups):
        x=cramer([first,*active],values)
        if x is None or min(x[:-1])<0:continue
        weights,v=x[:-1],x[-1]
        if any(sum(weights[g]*payoffs[g][a] for g in range(groups))>v for a in range(actions)):continue
        feasible.append((v,weights))
    assert feasible
    value=min(v for v,w in feasible)
    weights=min(w for v,w in feasible if v==value)
    return {'upper':value,'weights':weights}


def check_game(saved,posteriors,utility):
    expected=[[sum(posterior[c]*utility[c][a] for c in range(len(utility))) for a in range(len(utility[0]))] for posterior in posteriors]
    best=list(map(max,expected));assert min(best)>0
    normalized=[[value/maximum for value in row] for row,maximum in zip(expected,best)]
    parse=lambda rows:[[Q(v) for v in row] for row in rows]
    assert parse(saved['posteriors'])==posteriors and parse(saved['expected_utilities'])==expected
    assert list(map(Q,saved['best_utilities']))==best and parse(saved['normalized'])==normalized
    for method in ['all','two','pure','uniform']:
        p=tuple(map(Q,saved[method]['p']));assert sum(p)==1 and min(p)>=0
        attained=min(sum(x*y for x,y in zip(row,p)) for row in normalized)
        assert attained==Q(saved[method]['retention'])
        if method=='two':assert sum(x>0 for x in p)<=2
        if method=='pure':assert sum(x>0 for x in p)==1
        if method=='uniform':assert p==tuple([Q(1,len(utility[0]))]*len(utility[0]))
    certificate=dual_bound(normalized)
    assert certificate['upper']==Q(saved['all']['retention'])
    restricted=[]
    for subset in combinations(range(len(utility[0])),2):
        proof=dual_bound([[row[a] for a in subset] for row in normalized])
        restricted.append({'subset':subset,**proof})
    assert max(x['upper'] for x in restricted)==Q(saved['two']['retention'])
    assert max(min(row[a] for row in normalized) for a in range(len(utility[0])))==Q(saved['pure']['retention'])
    assert Q(saved['group_aware_upper'])==1
    return {'all_action_dual':certificate,'two_action_duals':restricted}


def main():
    out=ROOT/(sys.argv[1] if len(sys.argv)>1 else 'first-run')
    protocol=json.loads((ROOT/'PROTOCOL.json').read_text());result=json.loads((out/'results.json').read_text())
    assert result['protocol_sha256']==hashlib.sha256((ROOT/'PROTOCOL.json').read_bytes()).hexdigest()
    priors=sorted(set(permutations([Q(1,8),Q(1,4),Q(5,8)])))+[(Q(1,3),)*3]
    triples=sorted([*combinations(range(7),3),*((i,i,i) for i in range(7))])
    cohort=[(t,ch,safe) for t in triples for ch in protocol['channels'] for safe in [None,Q(1,8),Q(1,4),Q(1,2)]]
    assert len(cohort)==len(result['cases'])==840
    certificates=[];case_deltas=[];signal_games=0
    for expected,saved in zip(cohort,result['cases']):
        triple,ch,safe=expected
        assert list(triple)==saved['prior_indices'] and ch['id']==saved['channel']
        assert [[Q(v) for v in row] for row in saved['priors']]==[list(priors[i]) for i in triple]
        assert (Q(saved['safe_utility']) if saved['safe_utility'] is not None else None)==safe
        utility=[[Q(int(c==a)) for a in range(3)]+([safe] if safe is not None else []) for c in range(3)]
        assert [[Q(x) for x in row] for row in saved['utility']]==utility
        channel=[[Q(v) for v in row] for row in ch['class_rows']]
        assert len(saved['signals'])==len(channel[0])
        for signal,game in enumerate(saved['signals']):
            posterior=[];masses=[]
            for group in triple:
                joint=[priors[group][c]*channel[c][signal] for c in range(3)];mass=sum(joint)
                assert mass>0;masses.append(mass);posterior.append([x/mass for x in joint])
            assert list(map(Q,game['signal_masses']))==masses and game['signal']==signal
            proof=check_game(game,posterior,utility);proof.update(case_id=saved['id'],signal=signal);certificates.append(proof)
            # Exact group-independent class-to-signal rows imply fair-treatment ratio one.
            assert Q(saved['fair_treatment_maxratio'])==1
            ratios=[max(values)/min(values) for c in range(3) if min(values:=[row[c] for row in posterior])>0]
            assert Q(game['predictive_maxratio'])==max([Q(1),*ratios])
            signal_games+=1
        values={method:min(Q(g[method]['retention']) for g in saved['signals']) for method in ['all','two','pure','uniform']}
        assert {k:Q(v) for k,v in saved['retention'].items()}==values
        delta=values['all']-values['two'];assert Q(saved['primary_delta'])==delta;case_deltas.append(delta)
        if len(case_deltas)%20==0:print(json.dumps({'checked_cases':len(case_deltas)}),flush=True)
    case_deltas.sort();summary=result['summary']
    assert summary['improved']==sum(x>0 for x in case_deltas) and summary['tied']==sum(x==0 for x in case_deltas) and summary['regressed']==sum(x<0 for x in case_deltas)
    assert Q(summary['min_delta'])==case_deltas[0] and Q(summary['max_delta'])==case_deltas[-1]
    assert Q(summary['median_delta'])==(case_deltas[419]+case_deltas[420])/2
    anchor=check_game(result['anchor'],[[Q(8,9),Q(1,9)],[Q(5,9),Q(4,9)]],[[Q(0),Q(2,9)],[Q(1),Q(2,9)]])
    assert Q(result['anchor']['all']['retention'])==Q(3,4) and Q(result['anchor']['pure']['retention'])==Q(1,2)
    receipt={'state':'passed','cases':840,'signal_games':signal_games,'full_and_subset_dual_certificates':certificates,'anchor':anchor,'summary':summary,'scope':'Exact finite-menu primal/dual bounds, not universal rational fairness or population validation.'}
    (out/'independent-validation.json').write_text(json.dumps(receipt,default=lambda x:str(x) if isinstance(x,Q) else x,indent=2)+'\n')
    print(json.dumps({'state':'passed','cases':840,'signal_games':signal_games}),flush=True)


if __name__=='__main__':main()
